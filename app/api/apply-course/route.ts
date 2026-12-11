import { NextResponse } from "next/server";
import coursesContent from "@/content/courses.json";
import {
	FLIGHT_LOG_MAX_TOTAL_BYTES,
	fileExtension,
	formatFileSize,
	isFlightLogExtension,
	validateFlightLogs,
} from "@/lib/flightLogs";
import { matchesFlightLogType, safeAttachmentName } from "@/lib/flightLogs.server";
import { type MailAttachment, sendMail } from "@/lib/mailer";
import {
	emptyGuardianFields,
	type GuardianField,
	type GuardianFields,
	guardianLabels,
	guardianMaxLength,
	isMinor,
	validateGuardianFields,
} from "@/lib/guardian";
import {
	type ApplicationFormType,
	type ExperienceField,
	type ExperienceFields,
	emptyExperienceFields,
	experienceFieldMaxLength,
	experienceLabel,
	experienceSections,
	isExperienceForm,
	isFollowUpHidden,
	toApplicationFormType,
	validateExperienceFields,
} from "@/lib/pilotApplication";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CoursePayload = {
	title?: string;
	duration?: string;
	venue?: string;
	cost?: string;
};

type ApplicationPayload = {
	fullName?: string;
	dob?: string;
	email?: string;
	phone?: string;
	nationality?: string;
	weight?: string;
	batch?: string;
	education?: string;
	fitnessLevel?: string;
	sportsHistory?: string;
	coordinationActivities?: string;
	fearHandling?: string;
	motivation?: string;
} & Partial<Record<ExperienceField | GuardianField, unknown>>;

type RequestBody = {
	course?: CoursePayload;
	formType?: string;
	application?: ApplicationPayload;
};

const MAX_LENGTH = 5000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Flight logs plus generous room for the text fields; Vercel itself stops at 4.5 MB. */
const MAX_BODY_BYTES = FLIGHT_LOG_MAX_TOTAL_BYTES + 256 * 1024;

function countPhoneDigits(phone: string): number {
	return phone.replace(/\D/g, "").length;
}

function parseDobAgeYears(dobIso: string): number | null {
	const d = new Date(`${dobIso}T12:00:00`);
	if (Number.isNaN(d.getTime())) return null;
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const compare = new Date(d);
	compare.setHours(0, 0, 0, 0);
	if (compare > today) return null;
	let age = today.getFullYear() - d.getFullYear();
	const monthDiff = today.getMonth() - d.getMonth();
	if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d.getDate())) {
		age--;
	}
	return age;
}

function sanitize(value: unknown, maxLength = MAX_LENGTH): string {
	if (typeof value !== "string") return "";
	return value.trim().slice(0, maxLength);
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

function row(label: string, value: string): string {
	const display = value || "—";
	return `
		<tr>
			<td style="padding: 8px 12px; font-weight: 600; background: #F8FAFC; width: 220px; vertical-align: top;">${escapeHtml(label)}</td>
			<td style="padding: 8px 12px; vertical-align: top; white-space: pre-wrap;">${escapeHtml(display)}</td>
		</tr>
	`;
}

function fail(error: string, status = 400) {
	return NextResponse.json({ ok: false, error }, { status });
}

/**
 * The course's own setting in content/courses.json decides which form applies;
 * the value sent by the browser is only used if the course can't be found.
 */
function resolveFormType(title: string, submitted: unknown): ApplicationFormType {
	const course = coursesContent.items.find(
		(item) => item.title.trim() === title.trim(),
	) as { applicationForm?: string } | undefined;
	return toApplicationFormType(course ? course.applicationForm : submitted);
}

/**
 * Beginner forms are sent as JSON. Pilot forms are sent as multipart form data
 * (a "payload" JSON field plus optional "flightLogs" files).
 */
async function readRequest(
	request: Request,
): Promise<{ body: RequestBody; files: File[] } | NextResponse> {
	const contentType = request.headers.get("content-type") ?? "";

	if (!contentType.includes("multipart/form-data")) {
		try {
			return { body: (await request.json()) as RequestBody, files: [] };
		} catch {
			return fail("Invalid JSON payload");
		}
	}

	const contentLength = Number(request.headers.get("content-length") ?? 0);
	if (contentLength > MAX_BODY_BYTES) {
		return fail(
			`Your files are too large. Please keep them under ${formatFileSize(FLIGHT_LOG_MAX_TOTAL_BYTES)} in total.`,
			413,
		);
	}

	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return fail("Invalid form submission.");
	}

	let body: RequestBody;
	try {
		body = JSON.parse(String(formData.get("payload") ?? "")) as RequestBody;
	} catch {
		return fail("Invalid form submission.");
	}

	const files = formData
		.getAll("flightLogs")
		.filter((entry): entry is File => typeof entry !== "string")
		.filter((file) => file.name !== "" || file.size > 0);

	return { body, files };
}

export async function POST(request: Request) {
	const parsed = await readRequest(request);
	if (parsed instanceof NextResponse) return parsed;
	const { body, files } = parsed;

	const course = {
		title: sanitize(body.course?.title, 200),
		duration: sanitize(body.course?.duration, 100),
		venue: sanitize(body.course?.venue, 200),
		cost: sanitize(body.course?.cost, 100),
	};

	if (!course.title) {
		return fail("Course details are missing.");
	}

	const formType = resolveFormType(course.title, body.formType);
	const isExperience = isExperienceForm(formType);

	const app = {
		fullName: sanitize(body.application?.fullName, 200),
		dob: sanitize(body.application?.dob, 50),
		email: sanitize(body.application?.email, 200),
		phone: sanitize(body.application?.phone, 50),
		nationality: sanitize(body.application?.nationality, 100),
		weight: sanitize(body.application?.weight, 20),
		batch: sanitize(body.application?.batch, 200),
		education: sanitize(body.application?.education, 300),
		fitnessLevel: sanitize(body.application?.fitnessLevel, 100),
		sportsHistory: sanitize(body.application?.sportsHistory),
		coordinationActivities: sanitize(body.application?.coordinationActivities),
		fearHandling: sanitize(body.application?.fearHandling, 300),
		motivation: sanitize(body.application?.motivation),
	};

	const experience: ExperienceFields = { ...emptyExperienceFields };
	for (const key of Object.keys(emptyExperienceFields) as ExperienceField[]) {
		experience[key] = sanitize(body.application?.[key], experienceFieldMaxLength[key]);
	}

	const guardian: GuardianFields = { ...emptyGuardianFields };
	for (const key of Object.keys(emptyGuardianFields) as GuardianField[]) {
		guardian[key] = sanitize(body.application?.[key], guardianMaxLength[key]);
	}

	// Fields asked on every form.
	if (
		!app.fullName ||
		app.fullName.length < 2 ||
		!app.dob ||
		!app.email ||
		!app.phone ||
		!app.nationality ||
		app.nationality.length < 2 ||
		!app.weight ||
		!app.batch
	) {
		return fail("Please fill in all required fields correctly.");
	}

	// Parent / guardian details — required on every form when the applicant is under 18.
	const minor = isMinor(app.dob);
	const guardianErrors = Object.entries(
		validateGuardianFields({ ...guardian, dob: app.dob }),
	) as [GuardianField, string][];
	if (guardianErrors.length > 0) {
		const [key, message] = guardianErrors[0];
		return fail(`${guardianLabels[key]}: ${message}`);
	}

	if (isExperience) {
		const experienceErrors = Object.entries(
			validateExperienceFields(experience, formType),
		) as [ExperienceField, string][];
		if (experienceErrors.length > 0) {
			const [key, message] = experienceErrors[0];
			return fail(`${experienceLabel(key, formType)}: ${message}`);
		}
	} else {
		const fitnessLevels = ["Low", "Moderate", "Good", "Excellent"] as const;
		const fearHandlingOptions = [
			"I stay calm under pressure",
			"I manage fear well after some time",
			"I'm cautious but willing to push through",
			"I struggle with fear — looking to improve",
		] as const;

		if (
			!app.education ||
			app.education.length < 2 ||
			!app.fitnessLevel ||
			!app.fearHandling ||
			!app.motivation ||
			!app.sportsHistory ||
			!app.coordinationActivities
		) {
			return fail("Please fill in all required fields correctly.");
		}

		if (
			!fitnessLevels.includes(app.fitnessLevel as (typeof fitnessLevels)[number])
		) {
			return fail("Invalid fitness level.");
		}

		if (
			!fearHandlingOptions.includes(
				app.fearHandling as (typeof fearHandlingOptions)[number],
			)
		) {
			return fail("Invalid fear handling response.");
		}

		if (app.sportsHistory.length < 4 || app.coordinationActivities.length < 4) {
			return fail(
				"Please provide at least 4 characters in each text response where required.",
			);
		}

		if (app.motivation.length < 15) {
			return fail("Please write at least 15 characters for your motivation.");
		}
	}

	const age = parseDobAgeYears(app.dob);
	if (age === null) {
		return fail("Please provide a valid date of birth.");
	}
	if (age < 10 || age > 100) {
		return fail("Date of birth is not valid for application.");
	}

	const digits = countPhoneDigits(app.phone);
	if (digits < 8 || digits > 15) {
		return fail("Please provide a valid phone number.");
	}

	const weightNum = Number.parseFloat(app.weight.replace(",", "."));
	if (Number.isNaN(weightNum) || weightNum < 25 || weightNum > 250) {
		return fail("Please provide a valid weight between 25 and 250 kg.");
	}

	if (!EMAIL_REGEX.test(app.email)) {
		return fail("Please provide a valid email address.");
	}

	// Optional flight logs — pilot form only.
	const attachments: MailAttachment[] = [];
	if (files.length > 0) {
		if (!isExperience) {
			return fail("This course's application form doesn't accept file uploads.");
		}
		const fileError = validateFlightLogs(files);
		if (fileError) {
			return fail(fileError);
		}
		for (const file of files) {
			const ext = fileExtension(file.name);
			if (!isFlightLogExtension(ext)) {
				return fail("Unsupported file type.");
			}
			const content = Buffer.from(await file.arrayBuffer());
			if (!matchesFlightLogType(content, ext)) {
				return fail(
					`"${file.name}" doesn't look like a valid ${ext.toUpperCase()} file.`,
				);
			}
			attachments.push({ filename: safeAttachmentName(file.name, ext), content });
		}
	}
	const flightLogSummary =
		attachments.length > 0
			? `${attachments.length} attached: ${attachments.map((a) => a.filename).join(", ")}`
			: "None attached";

	const formLabel =
		formType === "SIV" ? " (SIV form)" : formType === "Pilot" ? " (pilot form)" : "";
	const subject = `Course Application — ${course.title} — ${app.fullName}`;

	const guardianRows: [string, string][] = minor
		? [
				["Under 18", `Yes (age ${age})`],
				[guardianLabels.guardianName, guardian.guardianName],
				[guardianLabels.guardianPhone, guardian.guardianPhone],
				[guardianLabels.guardianEmail, guardian.guardianEmail],
				[guardianLabels.guardianConsent, "Yes — confirmed on the form"],
			]
		: [];

	const courseRows: [string, string][] = [
		["Course", course.title],
		["Duration", course.duration],
		["Venue", course.venue],
		["Cost", course.cost],
	];
	const applicantRows: [string, string][] = [
		["Full Name", app.fullName],
		["Date of Birth", app.dob],
		...guardianRows,
		["Email", app.email],
		["Phone", app.phone],
		["Nationality", app.nationality],
		["Weight (kg)", app.weight],
		["Batch Applying For", app.batch],
		...(isExperience
			? []
			: ([
					["Education", app.education],
					["Fitness Level", app.fitnessLevel],
				] as [string, string][])),
	];

	/** Pilot / SIV answers grouped as on the form; hidden follow-ups are left out. */
	const experienceGroups: { title: string; rows: [string, string][] }[] =
		formType === "Beginner"
			? []
			: experienceSections[formType].map((section) => ({
					title: section.title,
					rows: section.fields
						.filter((field) => !isFollowUpHidden(field, experience))
						.map(
							(field) =>
								[experienceLabel(field, formType), experience[field]] as [
									string,
									string,
								],
						),
				}));
	if (experienceGroups.length > 0) {
		experienceGroups[experienceGroups.length - 1].rows.push([
			"Flight logs",
			flightLogSummary,
		]);
	}

	const textRow = ([label, value]: [string, string]) =>
		value.includes("\n") ? [`${label}:`, value, ""] : [`${label}: ${value || "—"}`];

	const textLines = [
		...courseRows.map(textRow).flat(),
		"",
		"— Applicant Details —",
		...applicantRows.map(textRow).flat(),
		...(isExperience
			? experienceGroups.flatMap((group) => [
					"",
					`— ${group.title} —`,
					...group.rows.map(textRow).flat(),
				])
			: [
					"",
					"Sports / Adventure Sports History:",
					app.sportsHistory || "—",
					"",
					"Coordination Activities (Dance / Yoga / Pilates / etc.):",
					app.coordinationActivities || "—",
					"",
					"How They Handle Fear:",
					app.fearHandling,
					"",
					"Motivation for Paragliding:",
					app.motivation,
				]),
	];
	const text = textLines.join("\n");

	const table = (title: string, rows: [string, string][]) => `
			<h3 style="color: #1A1D21; margin-top: 24px; margin-bottom: 8px;">${escapeHtml(title)}</h3>
			<table style="border-collapse: collapse; width: 100%;">
				${rows.map(([label, value]) => row(label, value)).join("")}
			</table>
		`;

	const responsesSection = isExperience
		? experienceGroups.map((group) => table(group.title, group.rows)).join("")
		: table("Responses", [
				["Sports / Adventure Sports History", app.sportsHistory],
				["Coordination Activities", app.coordinationActivities],
				["How They Handle Fear", app.fearHandling],
				["Motivation for Paragliding", app.motivation],
			]);

	const html = `
		<div style="font-family: Arial, sans-serif; max-width: 640px;">
			<h2 style="color: #0D5C8F; margin-bottom: 8px;">New course application</h2>
			<p style="color: #5A6370; margin-top: 0;">Submitted via the PG Gurukul website course application form${formLabel}.</p>
			${minor ? `<p style="background: #FFF7E6; border: 1px solid #F5C26B; padding: 8px 12px; border-radius: 6px;"><strong>Applicant is under 18</strong> — parent / guardian details are below.</p>` : ""}
			${table("Course", courseRows)}
			${table("Applicant", applicantRows)}
			${responsesSection}
		</div>
	`;

	try {
		await sendMail({
			subject,
			text,
			html,
			replyTo: app.email,
			attachments: attachments.length > 0 ? attachments : undefined,
		});
		return NextResponse.json({ ok: true });
	} catch (error) {
		console.error("[api/apply-course] Failed to send email:", error);
		const configError =
			error instanceof Error && error.message.startsWith("Missing required");
		return NextResponse.json(
			{
				ok: false,
				error: configError
					? "Email service is not configured. Please contact the administrator."
					: "Failed to submit your application. Please try again later.",
			},
			{ status: 500 },
		);
	}
}
