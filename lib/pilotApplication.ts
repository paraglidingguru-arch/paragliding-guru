/**
 * Application forms for courses that need prior flying experience.
 *
 * Each course picks its form in content/courses.json (`applicationForm`,
 * editable in Pages CMS):
 *   - "Beginner": personal details + fitness / motivation questions
 *     (defined in components/home/CoursesSection.tsx)
 *   - "Pilot":    flying-experience questions (used by XC)
 *   - "SIV":      flying experience + equipment + safety questions (used by SIV)
 *
 * Shared by the browser form and the API route (app/api/apply-course) so both
 * enforce exactly the same rules. Pure functions only — no Node APIs.
 */

export const APPLICATION_FORM_TYPES = ["Beginner", "Pilot", "SIV"] as const;
export type ApplicationFormType = (typeof APPLICATION_FORM_TYPES)[number];

export function toApplicationFormType(value: unknown): ApplicationFormType {
	if (value === "Pilot" || value === "SIV") return value;
	return "Beginner";
}

/** Pilot and SIV forms both ask about flying experience and accept flight logs. */
export function isExperienceForm(formType: ApplicationFormType): boolean {
	return formType === "Pilot" || formType === "SIV";
}

export const FITNESS_LEVELS = ["Low", "Moderate", "Good", "Excellent"];
export const YES_NO = ["Yes", "No"];
export const wingCertifications = ["EN-A", "EN-B", "EN-C", "EN-D", "CCC"];
export const ippiLevels = [
	"None",
	"IPPI 1",
	"IPPI 2",
	"IPPI 3",
	"IPPI 4",
	"IPPI 5",
];

export type ExperienceFields = {
	totalHours: string;
	thermalHours: string;
	dynamicHours: string;
	sitesFlown: string;
	wingModel: string;
	wingCertification: string;
	equipment: string;
	harness: string;
	reserve: string;
	reserveRepackDate: string;
	ippiLevel: string;
	license: string;
	previousCourses: string;
	sivBefore: string;
	sivBeforeDetails: string;
	fitnessLevel: string;
	hasInjury: string;
	injuryDetails: string;
	goals: string;
};

export type ExperienceField = keyof ExperienceFields;

export const emptyExperienceFields: ExperienceFields = {
	totalHours: "",
	thermalHours: "",
	dynamicHours: "",
	sitesFlown: "",
	wingModel: "",
	wingCertification: "",
	equipment: "",
	harness: "",
	reserve: "",
	reserveRepackDate: "",
	ippiLevel: "",
	license: "",
	previousCourses: "",
	sivBefore: "",
	sivBeforeDetails: "",
	fitnessLevel: "",
	hasInjury: "",
	injuryDetails: "",
	goals: "",
};

/** Questions on each form, in the order they appear in the form and the email. */
export const experienceSections: Record<
	"Pilot" | "SIV",
	{ title: string; fields: ExperienceField[] }[]
> = {
	Pilot: [
		{
			title: "Flying experience",
			fields: [
				"totalHours",
				"thermalHours",
				"dynamicHours",
				"sitesFlown",
				"wingModel",
				"wingCertification",
				"equipment",
				"ippiLevel",
				"license",
				"previousCourses",
				"goals",
			],
		},
	],
	SIV: [
		{
			title: "Flying experience",
			fields: [
				"license",
				"ippiLevel",
				"totalHours",
				"thermalHours",
				"dynamicHours",
				"sitesFlown",
				"previousCourses",
				"sivBefore",
				"sivBeforeDetails",
			],
		},
		{
			title: "Equipment",
			fields: [
				"wingModel",
				"wingCertification",
				"harness",
				"reserve",
				"reserveRepackDate",
			],
		},
		{
			title: "Health & safety",
			fields: ["fitnessLevel", "hasInjury", "injuryDetails"],
		},
		{ title: "Your goals", fields: ["goals"] },
	],
};

export function experienceFieldsFor(formType: ApplicationFormType): ExperienceField[] {
	if (formType === "Beginner") return [];
	return experienceSections[formType].flatMap((section) => section.fields);
}

const labels: Record<ExperienceField, string> = {
	totalHours: "Total flying hours",
	thermalHours: "Thermal flying hours",
	dynamicHours: "Dynamic / ridge soaring hours",
	sitesFlown: "Sites flown",
	wingModel: "Wing (make & model)",
	wingCertification: "Wing certification",
	equipment: "Harness, reserve & instruments",
	harness: "Harness (make & model)",
	reserve: "Reserve (make & model)",
	reserveRepackDate: "Reserve – last repack date",
	ippiLevel: "IPPI level",
	license: "License held",
	previousCourses: "Courses done at previous schools",
	sivBefore: "Have you done an SIV before?",
	sivBeforeDetails: "If yes, when and where?",
	fitnessLevel: "Fitness level",
	hasInjury:
		"Any previous injury, physical limitation, or safety information the instructor should know?",
	injuryDetails: "If yes, please explain",
	goals: "What do you want to achieve from this course?",
};

/** Where the SIV form words a question differently from the XC form. */
const sivLabels: Partial<Record<ExperienceField, string>> = {
	license: "Pilot rating / license",
	wingModel: "Wing (make, model & size)",
};

export function experienceLabel(
	field: ExperienceField,
	formType: ApplicationFormType,
): string {
	return (formType === "SIV" ? sivLabels[field] : undefined) ?? labels[field];
}

/** Max characters accepted per field (anything longer is cut on the server). */
export const experienceFieldMaxLength: Record<ExperienceField, number> = {
	totalHours: 10,
	thermalHours: 10,
	dynamicHours: 10,
	sitesFlown: 2000,
	wingModel: 200,
	wingCertification: 20,
	equipment: 500,
	harness: 200,
	reserve: 200,
	reserveRepackDate: 20,
	ippiLevel: 20,
	license: 300,
	previousCourses: 2000,
	sivBefore: 5,
	sivBeforeDetails: 500,
	fitnessLevel: 20,
	hasInjury: 5,
	injuryDetails: 5000,
	goals: 5000,
};

/** Follow-up questions only count when the Yes/No answer before them is "Yes". */
export function isFollowUpHidden(field: ExperienceField, form: ExperienceFields): boolean {
	if (field === "sivBeforeDetails") return form.sivBefore !== "Yes";
	if (field === "injuryDetails") return form.hasInjury !== "Yes";
	return false;
}

const MAX_HOURS = 20000;

function parseHours(value: string): number | null {
	const trimmed = value.trim().replace(",", ".");
	if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
	const hours = Number.parseFloat(trimmed);
	return Number.isFinite(hours) ? hours : null;
}

/** Parses a yyyy-mm-dd date at local noon; null if invalid. */
export function parseIsoDate(value: string): Date | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
	const date = new Date(`${value}T12:00:00`);
	return Number.isNaN(date.getTime()) ? null : date;
}

function isFutureDate(date: Date): boolean {
	const today = new Date();
	today.setHours(23, 59, 59, 999);
	return date > today;
}

function requireText(value: string, emptyMessage: string, minLength = 2) {
	const trimmed = value.trim();
	if (!trimmed) return emptyMessage;
	if (trimmed.length < minLength) {
		return `Please enter at least ${minLength} characters.`;
	}
	return undefined;
}

function requireOption(value: string, options: string[], emptyMessage: string) {
	if (!value) return emptyMessage;
	if (!options.includes(value)) return "Please select a valid option.";
	return undefined;
}

function hoursError(value: string): string | undefined {
	if (!value.trim()) return "Required. Enter 0 if you have none.";
	const parsed = parseHours(value);
	if (parsed === null) return "Enter the number of hours, e.g. 45 or 12.5.";
	if (parsed > MAX_HOURS) return "Please check this number.";
	return undefined;
}

function partOfTotalError(value: string, form: ExperienceFields): string | undefined {
	const base = hoursError(value);
	if (base) return base;
	const part = parseHours(value);
	const total = parseHours(form.totalHours);
	if (part !== null && total !== null && part > total) {
		return "Can't be more than your total flying hours.";
	}
	return undefined;
}

const validators: Record<
	ExperienceField,
	(form: ExperienceFields, formType: ApplicationFormType) => string | undefined
> = {
	totalHours: (f) => hoursError(f.totalHours),
	thermalHours: (f) => partOfTotalError(f.thermalHours, f),
	dynamicHours: (f) => partOfTotalError(f.dynamicHours, f),
	sitesFlown: (f) => requireText(f.sitesFlown, "Please list the sites you have flown."),
	wingModel: (f, t) =>
		requireText(
			f.wingModel,
			t === "SIV"
				? "Please enter your wing's make, model and size."
				: "Please enter your wing's make and model.",
		),
	wingCertification: (f) =>
		requireOption(
			f.wingCertification,
			wingCertifications,
			"Please select your wing's certification.",
		),
	equipment: (f) =>
		requireText(f.equipment, "Please describe your harness, reserve and instruments."),
	harness: (f) => requireText(f.harness, "Please enter your harness make and model."),
	reserve: (f) => requireText(f.reserve, "Please enter your reserve make and model."),
	reserveRepackDate: (f) => {
		if (!f.reserveRepackDate) return "Last repack date is required.";
		const date = parseIsoDate(f.reserveRepackDate);
		if (!date) return "Please enter a valid date.";
		if (isFutureDate(date)) return "The repack date can't be in the future.";
		return undefined;
	},
	ippiLevel: (f) => requireOption(f.ippiLevel, ippiLevels, "Please select your IPPI level."),
	license: (f, t) =>
		requireText(
			f.license,
			t === "SIV"
				? 'Required. e.g. "ACI license, P3". Write "None" if you don\'t hold one.'
				: 'Required. Write "None" if you don\'t hold a license.',
		),
	previousCourses: (f) =>
		requireText(
			f.previousCourses,
			'Required. Write "None" if you haven\'t trained at another school.',
		),
	sivBefore: (f) => requireOption(f.sivBefore, YES_NO, "Please select Yes or No."),
	sivBeforeDetails: (f) =>
		requireText(f.sivBeforeDetails, "Please tell us when and where."),
	fitnessLevel: (f) =>
		requireOption(f.fitnessLevel, FITNESS_LEVELS, "Please select your fitness level."),
	hasInjury: (f) => requireOption(f.hasInjury, YES_NO, "Please select Yes or No."),
	injuryDetails: (f) =>
		requireText(
			f.injuryDetails,
			"Please explain so the instructor can plan for it.",
			4,
		),
	goals: (f) => {
		const goals = f.goals.trim();
		if (!goals) return "Please tell us what you want to achieve.";
		if (goals.length < 15) return "Please write at least 15 characters.";
		return undefined;
	},
};

/**
 * Returns an error message for every invalid field on this form
 * (empty object = valid). Hidden follow-up questions are skipped.
 */
export function validateExperienceFields(
	form: ExperienceFields,
	formType: ApplicationFormType,
): Partial<Record<ExperienceField, string>> {
	const errors: Partial<Record<ExperienceField, string>> = {};
	for (const field of experienceFieldsFor(formType)) {
		if (isFollowUpHidden(field, form)) continue;
		const message = validators[field](form, formType);
		if (message) errors[field] = message;
	}
	return errors;
}

/** The answers that belong to this form, with hidden follow-ups blanked. */
export function pickExperienceAnswers(
	form: ExperienceFields,
	formType: ApplicationFormType,
): Partial<ExperienceFields> {
	return Object.fromEntries(
		experienceFieldsFor(formType).map((field) => [
			field,
			isFollowUpHidden(field, form) ? "" : form[field],
		]),
	);
}
