"use client";

import AccessTimeIcon from "@mui/icons-material/AccessTime";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CloseIcon from "@mui/icons-material/Close";
import EventIcon from "@mui/icons-material/Event";
import LocationOnIcon from "@mui/icons-material/LocationOn";
import SendIcon from "@mui/icons-material/Send";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
	Dialog,
	DialogContent,
	FormControl,
	FormControlLabel,
	FormHelperText,
	FormLabel,
	Grid,
	IconButton,
	InputLabel,
	MenuItem,
	Radio,
	RadioGroup,
	Select,
	type SelectChangeEvent,
	Stack,
	TextField,
	Typography,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import { useState } from "react";
import {
	type Control,
	Controller,
	type SubmitHandler,
	type UseFormClearErrors,
	useForm,
	useWatch,
} from "react-hook-form";
import coursesContent from "@/content/courses.json";
import {
	FLIGHT_LOG_ACCEPT,
	FLIGHT_LOG_MAX_FILES,
	FLIGHT_LOG_MAX_TOTAL_BYTES,
	formatFileSize,
	validateFlightLogs,
} from "@/lib/flightLogs";
import {
	emptyGuardianFields,
	GUARDIAN_CONSENT_TEXT,
	type GuardianFields,
	guardianLabels,
	isMinor,
	pickGuardianAnswers,
	validateGuardianFields,
} from "@/lib/guardian";
import {
	type ApplicationFormType,
	type ExperienceField,
	type ExperienceFields,
	emptyExperienceFields,
	experienceLabel,
	FITNESS_LEVELS,
	ippiLevels,
	isExperienceForm,
	pickExperienceAnswers,
	toApplicationFormType,
	validateExperienceFields,
	wingCertifications,
	YES_NO,
} from "@/lib/pilotApplication";
import { assets } from "./assets";

type CourseSchedule = {
	note?: string;
	sessions?: string[];
};

type Course = {
	title: string;
	primaryDescription: string;
	secondaryDescription: string;
	duration: string;
	venue: string;
	cost: string;
	level: "Beginner" | "Intermediate" | "Advanced";
	tag: string;
	featured?: boolean;
	image?: string;
	schedule?: CourseSchedule;
	/** "Beginner", "Pilot" (XC) or "SIV" — which application form opens (set per course in Pages CMS). */
	applicationForm?: string;
};

/** Falls back to the shared course visual when no image is set in the CMS. */
function courseImageSrc(course: Course) {
	return course.image?.trim() || assets.gallery9.src;
}

const levelColors = {
	Beginner: { bg: "#ceeedc", color: "#0a5b2f" },
	Intermediate: { bg: "#f5edd9", color: "#6e4f06" },
	Advanced: { bg: "#fee6e4", color: "#b3261e" },
};

const fitnessLevels = FITNESS_LEVELS;
const fearHandlingOptions = [
	"I stay calm under pressure",
	"I manage fear well after some time",
	"I'm cautious but willing to push through",
	"I struggle with fear — looking to improve",
];

/** Keeps the dropdown inside the Dialog so menu clicks aren’t swallowed by focus / scroll-lock. */
const dialogSelectMenuProps = {
	disablePortal: true,
	disableScrollLock: true,
} as const;

/** Asked on every application form. */
type CommonFields = {
	fullName: string;
	dob: string;
	email: string;
	phone: string;
	nationality: string;
	weight: string;
	batch: string;
};

/** Asked only on the beginner form. */
type BeginnerFields = {
	education: string;
	fitnessLevel: string;
	sportsHistory: string;
	coordinationActivities: string;
	fearHandling: string;
	motivation: string;
};

type ApplicationForm = CommonFields &
	BeginnerFields &
	ExperienceFields &
	GuardianFields;

const commonFieldNames: (keyof CommonFields)[] = [
	"fullName",
	"dob",
	"email",
	"phone",
	"nationality",
	"weight",
	"batch",
];
const beginnerFieldNames: (keyof BeginnerFields)[] = [
	"education",
	"fitnessLevel",
	"sportsHistory",
	"coordinationActivities",
	"fearHandling",
	"motivation",
];

const emptyForm: ApplicationForm = {
	...emptyExperienceFields,
	...emptyGuardianFields,
	fullName: "",
	dob: "",
	email: "",
	phone: "",
	nationality: "",
	weight: "",
	batch: "",
	education: "",
	fitnessLevel: "",
	sportsHistory: "",
	coordinationActivities: "",
	fearHandling: "",
	motivation: "",
};

/** Only the fields that belong to this form type are sent to the server. */
function pickApplicationFields(
	form: ApplicationForm,
	formType: ApplicationFormType,
): Partial<ApplicationForm> {
	const common = Object.fromEntries(
		commonFieldNames.map((name) => [name, form[name]]),
	);
	const specific = isExperienceForm(formType)
		? pickExperienceAnswers(form, formType)
		: Object.fromEntries(beginnerFieldNames.map((name) => [name, form[name]]));
	return { ...common, ...pickGuardianAnswers(form), ...specific };
}

type FormErrors = Partial<Record<keyof ApplicationForm, string>>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateApplicationForm(
	form: ApplicationForm,
	formType: ApplicationFormType,
): FormErrors {
	const errors: FormErrors = {};

	const fullName = form.fullName.trim();
	if (!fullName) {
		errors.fullName = "Full name is required.";
	} else if (fullName.length < 2) {
		errors.fullName = "Please enter at least 2 characters.";
	} else if (fullName.length > 200) {
		errors.fullName = "Name must be at most 200 characters.";
	}

	if (!form.dob) {
		errors.dob = "Date of birth is required.";
	} else {
		const dob = new Date(`${form.dob}T12:00:00`);
		if (Number.isNaN(dob.getTime())) {
			errors.dob = "Please enter a valid date.";
		} else {
			const today = new Date();
			today.setHours(0, 0, 0, 0);
			const compare = new Date(dob);
			compare.setHours(0, 0, 0, 0);
			if (compare > today) {
				errors.dob = "Date of birth cannot be in the future.";
			} else {
				let age = today.getFullYear() - dob.getFullYear();
				const monthDiff = today.getMonth() - dob.getMonth();
				if (
					monthDiff < 0 ||
					(monthDiff === 0 && today.getDate() < dob.getDate())
				) {
					age--;
				}
				if (age < 10) {
					errors.dob = "Applicants must be at least 10 years old.";
				}
				if (age > 100) {
					errors.dob = "Please verify your date of birth.";
				}
			}
		}
	}

	const email = form.email.trim();
	if (!email) {
		errors.email = "Email is required.";
	} else if (!EMAIL_REGEX.test(email)) {
		errors.email = "Please enter a valid email address.";
	} else if (email.length > 200) {
		errors.email = "Email is too long.";
	}

	const phoneDigits = form.phone.replace(/\D/g, "");
	if (!form.phone.trim()) {
		errors.phone = "Phone number is required.";
	} else if (phoneDigits.length < 10) {
		errors.phone = "Enter a valid number with at least 10 digits.";
	} else if (phoneDigits.length > 15) {
		errors.phone = "Phone number has too many digits (max 15).";
	}

	const nationality = form.nationality.trim();
	if (!nationality) {
		errors.nationality = "Nationality is required.";
	} else if (nationality.length < 2) {
		errors.nationality = "Please enter at least 2 characters.";
	}

	const weightStr = form.weight.trim().replace(",", ".");
	if (!weightStr) {
		errors.weight = "Weight is required.";
	} else {
		const w = Number.parseFloat(weightStr);
		if (Number.isNaN(w)) {
			errors.weight = "Please enter a valid weight in kg.";
		} else if (w < 25 || w > 250) {
			errors.weight = "Enter a weight between 25 and 250 kg.";
		}
	}

	if (!form.batch.trim()) {
		errors.batch = "Please select which batch you are applying for.";
	}

	Object.assign(errors, validateGuardianFields(form));

	if (isExperienceForm(formType)) {
		return { ...errors, ...validateExperienceFields(form, formType) };
	}

	const education = form.education.trim();
	if (!education) {
		errors.education = "Education is required.";
	} else if (education.length < 2) {
		errors.education = "Please enter your education (at least 2 characters).";
	}

	if (!form.fitnessLevel) {
		errors.fitnessLevel = "Please select your fitness level.";
	} else if (!fitnessLevels.includes(form.fitnessLevel)) {
		errors.fitnessLevel = "Please select a valid fitness level.";
	}

	const sportsHistory = form.sportsHistory.trim();
	if (!sportsHistory) {
		errors.sportsHistory =
			'This field is required. Write "None" if you have no prior experience.';
	} else if (sportsHistory.length < 4) {
		errors.sportsHistory =
			'Please enter at least 4 characters (e.g. "Football).';
	}

	const coordinationActivities = form.coordinationActivities.trim();
	if (!coordinationActivities) {
		errors.coordinationActivities =
			'This field is required. Write "None" if not applicable.';
	} else if (coordinationActivities.length < 4) {
		errors.coordinationActivities =
			'Please enter at least 4 characters (e.g. "Football).';
	}

	if (!form.fearHandling) {
		errors.fearHandling = "Please select how you handle fear.";
	} else if (!fearHandlingOptions.includes(form.fearHandling)) {
		errors.fearHandling = "Please select a valid option.";
	}

	const motivation = form.motivation.trim();
	if (!motivation) {
		errors.motivation = "Motivation is required.";
	} else if (motivation.length < 15) {
		errors.motivation =
			"Please write at least 15 characters about your motivation.";
	}

	return errors;
}

function CourseCard({
	course,
	onViewDetails,
}: {
	course: Course;
	onViewDetails: (course: Course) => void;
}) {
	const levelStyle = levelColors[course.level];

	return (
		<Box
			sx={{
				height: "100%",
				borderRadius: 3,
				overflow: "hidden",
				bgcolor: "#FFFFFF",
				border: course.featured ? "2px solid #4f81c3" : "1px solid #E2E8F0",
				boxShadow: course.featured
					? "0 20px 40px -15px rgba(13, 92, 143, 0.2)"
					: "0 4px 20px rgba(0,0,0,0.06)",
				transition: "all 0.3s ease",
				position: "relative",
				"&:hover": {
					transform: "translateY(-8px)",
					boxShadow: "0 25px 50px -15px rgba(0,0,0,0.15)",
				},
			}}
		>
			{course.featured && (
				<Box
					sx={{
						position: "absolute",
						top: 16,
						right: 16,
						zIndex: 2,
					}}
				>
					<Chip
						label="Recommended"
						size="small"
						sx={{
							bgcolor: "#1361af",
							color: "#FFFFFF",
							fontWeight: 600,
							fontSize: 11,
						}}
					/>
				</Box>
			)}

			<Box
				sx={{
					position: "relative",
					height: 180,
					overflow: "hidden",
				}}
			>
				<Box
					component="img"
					src={courseImageSrc(course)}
					alt={course.title}
					sx={{
						width: "100%",
						height: "100%",
						objectFit: "cover",
						transition: "transform 0.3s ease",
					}}
				/>
				<Box
					sx={{
						position: "absolute",
						inset: 0,
						background:
							"linear-gradient(180deg, transparent 30%, rgba(15, 23, 42, 0.8) 100%)",
					}}
				/>
				<Box
					sx={{
						position: "absolute",
						bottom: 12,
						left: 12,
						right: 12,
						display: "flex",
						gap: 1,
					}}
				>
					<Chip
						label={course.level}
						size="small"
						sx={{
							bgcolor: levelStyle.bg,
							color: levelStyle.color,
							fontWeight: 600,
							fontSize: 11,
							backdropFilter: "blur(8px)",
						}}
					/>
				</Box>
			</Box>

			<Box sx={{ p: 3 }}>
				<Stack spacing={2}>
					<Typography
						variant="h4"
						sx={{
							color: "#1A1D21",
							fontSize: 20,
						}}
					>
						{course.title}
					</Typography>

					<Typography
						sx={{
							color: "#5A6370",
							fontSize: 14,
							lineHeight: 1.6,
							minHeight: 66,
						}}
					>
						{course.primaryDescription}
					</Typography>

					<Stack spacing={1}>
						<Stack direction="row" spacing={1} alignItems="center">
							<AccessTimeIcon sx={{ fontSize: 18, color: "#94A3B8" }} />
							<Typography sx={{ color: "#5A6370", fontSize: 14 }}>
								<strong style={{ color: "#1A1D21" }}>
									{course.duration}
								</strong>{" "}
							</Typography>
						</Stack>
						<Stack direction="row" spacing={1} alignItems="center">
							<LocationOnIcon sx={{ fontSize: 18, color: "#94A3B8" }} />
							<Typography sx={{ color: "#5A6370", fontSize: 14 }}>
								{course.venue}
							</Typography>
						</Stack>
					</Stack>

					<Box
						sx={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							pt: 2,
							borderTop: "1px solid #E2E8F0",
						}}
					>
						<Box>
							<Typography
								sx={{
									fontSize: 24,
									fontWeight: 700,
									color: "#0D5C8F",
									fontFamily: "var(--font-outfit)",
								}}
							>
								{course.cost}
							</Typography>
							<Typography sx={{ fontSize: 12, color: "#94A3B8" }}>
								Course Fee
							</Typography>
						</Box>
						<Button
							variant="contained"
							endIcon={<ArrowForwardIcon />}
							onClick={() => onViewDetails(course)}
						>
							View Details
						</Button>
					</Box>
				</Stack>
			</Box>
		</Box>
	);
}

function CourseDetailsDialog({
	course,
	open,
	onClose,
	onApply,
}: {
	course: Course | null;
	open: boolean;
	onClose: () => void;
	onApply: () => void;
}) {
	const theme = useTheme();
	const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));

	if (!course) return null;
	const levelStyle = levelColors[course.level];
	const sessions = course.schedule?.sessions ?? [];
	const scheduleNote = course.schedule?.note ?? "";

	return (
		<Dialog
			open={open}
			onClose={onClose}
			maxWidth="md"
			fullWidth
			fullScreen={fullScreen}
			scroll="paper"
			slotProps={{
				paper: {
					sx: {
						borderRadius: { xs: 0, sm: 3 },
						overflow: "hidden",
						display: "flex",
						flexDirection: "column",
					},
				},
			}}
		>
			<Box
				sx={{
					position: "relative",
					height: { xs: 180, md: 220 },
					overflow: "hidden",
					flexShrink: 0,
				}}
			>
				<Box
					component="img"
					src={courseImageSrc(course)}
					alt={course.title}
					sx={{
						width: "100%",
						height: "100%",
						objectFit: "cover",
					}}
				/>
				<Box
					sx={{
						position: "absolute",
						inset: 0,
						background:
							"linear-gradient(180deg, rgba(15, 23, 42, 0.2) 0%, rgba(15, 23, 42, 0.85) 100%)",
					}}
				/>
				<IconButton
					onClick={onClose}
					aria-label="Close"
					sx={{
						position: "absolute",
						top: 12,
						right: 12,
						bgcolor: "rgba(255,255,255,0.95)",
						color: "#1A1D21",
						"&:hover": { bgcolor: "#FFFFFF" },
					}}
				>
					<CloseIcon />
				</IconButton>
				<Box
					sx={{
						position: "absolute",
						bottom: 20,
						left: 24,
						right: 24,
					}}
				>
					<Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
						<Chip
							label={course.level}
							size="small"
							sx={{
								bgcolor: levelStyle.bg,
								color: levelStyle.color,
								fontWeight: 600,
								fontSize: 11,
							}}
						/>
						{course.tag && (
							<Chip
								label={course.tag}
								size="small"
								sx={{
									bgcolor: "rgba(255,255,255,0.2)",
									color: "#FFFFFF",
									fontWeight: 600,
									fontSize: 11,
									backdropFilter: "blur(8px)",
								}}
							/>
						)}
					</Stack>
					<Typography
						variant="h3"
						sx={{
							color: "#FFFFFF",
							fontSize: { xs: 24, md: 32 },
							fontWeight: 700,
							fontFamily: "var(--font-outfit)",
						}}
					>
						{course.title}
					</Typography>
				</Box>
			</Box>

			<DialogContent sx={{ p: { xs: 3, md: 4 }, flex: 1, overflowY: "auto" }}>
				<Stack spacing={3}>
					<Typography
						sx={{
							color: "#5A6370",
							fontSize: 16,
							lineHeight: 1.7,
						}}
					>
						{course.primaryDescription}
						<br />
						{course.secondaryDescription}
						<br />
						<br />
						<span>*individual learning for each student might vary.</span>
						<br />
						<span>*prices based on number of days mentioned</span>
						<br />
						<span>*days may vary according to weather conditions</span>
					</Typography>

					<Grid container spacing={2}>
						<Grid size={{ xs: 12, sm: 4 }}>
							<Stack
								direction="row"
								spacing={1.5}
								alignItems="center"
								sx={{
									p: 2,
									bgcolor: "#F8FAFC",
									borderRadius: 2,
									border: "1px solid #E2E8F0",
								}}
							>
								<AccessTimeIcon sx={{ color: "#0D5C8F" }} />
								<Box>
									<Typography
										sx={{
											fontSize: 11,
											color: "#94A3B8",
											textTransform: "uppercase",
											letterSpacing: "0.05em",
											fontWeight: 600,
										}}
									>
										Duration
									</Typography>
									<Typography
										sx={{ fontSize: 15, fontWeight: 600, color: "#1A1D21" }}
									>
										{course.duration}
									</Typography>
								</Box>
							</Stack>
						</Grid>
						<Grid size={{ xs: 12, sm: 4 }}>
							<Stack
								direction="row"
								spacing={1.5}
								alignItems="center"
								sx={{
									p: 2,
									bgcolor: "#F8FAFC",
									borderRadius: 2,
									border: "1px solid #E2E8F0",
								}}
							>
								<LocationOnIcon sx={{ color: "#0D5C8F" }} />
								<Box>
									<Typography
										sx={{
											fontSize: 11,
											color: "#94A3B8",
											textTransform: "uppercase",
											letterSpacing: "0.05em",
											fontWeight: 600,
										}}
									>
										Location
									</Typography>
									<Typography
										sx={{ fontSize: 15, fontWeight: 600, color: "#1A1D21" }}
									>
										{course.venue}
									</Typography>
								</Box>
							</Stack>
						</Grid>
						<Grid size={{ xs: 12, sm: 4 }}>
							<Stack
								direction="row"
								spacing={1.5}
								alignItems="center"
								sx={{
									p: 2,
									bgcolor: "rgba(13, 92, 143, 0.06)",
									borderRadius: 2,
									border: "1px solid rgba(13, 92, 143, 0.15)",
								}}
							>
								<Box>
									<Typography
										sx={{
											fontSize: 11,
											color: "#94A3B8",
											textTransform: "uppercase",
											letterSpacing: "0.05em",
											fontWeight: 600,
										}}
									>
										Cost
									</Typography>
									<Typography
										sx={{
											fontSize: 18,
											fontWeight: 700,
											color: "#0D5C8F",
											fontFamily: "var(--font-outfit)",
										}}
									>
										{course.cost}
									</Typography>
								</Box>
							</Stack>
						</Grid>
					</Grid>

					<Box>
						<Stack
							direction="row"
							spacing={1}
							alignItems="center"
							sx={{ mb: 1.5 }}
						>
							<EventIcon sx={{ color: "#0D5C8F", fontSize: 22 }} />
							<Typography
								variant="h5"
								sx={{
									color: "#1A1D21",
									fontSize: 18,
									fontWeight: 700,
								}}
							>
								Upcoming Dates
							</Typography>
						</Stack>
						{scheduleNote && (
							<Typography
								sx={{
									color: "#5A6370",
									fontSize: 14,
									mb: sessions.length > 0 ? 1.5 : 0,
									fontStyle: "italic",
								}}
							>
								{scheduleNote}
							</Typography>
						)}
						{sessions.length > 0 && (
							<Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
								{sessions.map((session) => (
									<Chip
										key={session}
										label={session}
										sx={{
											bgcolor: "#FFFFFF",
											border: "1px solid #E2E8F0",
											color: "#1A1D21",
											fontWeight: 500,
											fontSize: 13,
										}}
									/>
								))}
							</Stack>
						)}
						{sessions.length === 0 && (
							<Typography sx={{ color: "#5A6370", fontSize: 14 }}>
								Contact us to know more about the upcoming dates.
							</Typography>
						)}
					</Box>

					<Box
						sx={{
							pt: 2,
							borderTop: "1px solid #E2E8F0",
							display: "flex",
							justifyContent: "flex-end",
							gap: 2,
						}}
					>
						<Button
							variant="text"
							onClick={onClose}
							sx={{ color: "#5A6370", textTransform: "none" }}
						>
							Close
						</Button>
						<Button
							variant="contained"
							size="large"
							onClick={onApply}
							sx={{
								px: 4,
								py: 1.25,
								textTransform: "none",
								fontWeight: 600,
							}}
						>
							Apply Now
						</Button>
					</Box>
				</Stack>
			</DialogContent>
		</Dialog>
	);
}

type FieldControlProps = {
	control: Control<ApplicationForm>;
	clearErrors: UseFormClearErrors<ApplicationForm>;
};

/** Any text-valued field of the application form. */
type TextFieldName = Exclude<keyof ApplicationForm, never>;

function ApplicationTextField({
	name,
	label,
	control,
	clearErrors,
	helperText,
	placeholder,
	multiline = false,
	rows,
	numeric = false,
	date = false,
	type,
}: FieldControlProps & {
	name: TextFieldName;
	label: string;
	helperText?: string;
	placeholder?: string;
	multiline?: boolean;
	rows?: number;
	numeric?: boolean;
	date?: boolean;
	type?: "email" | "tel";
}) {
	return (
		<Controller
			name={name}
			control={control}
			render={({ field, fieldState }) => (
				<TextField
					label={label}
					placeholder={placeholder}
					fullWidth
					required
					multiline={multiline}
					rows={rows}
					type={numeric ? "number" : date ? "date" : (type ?? "text")}
					slotProps={{
						...(numeric
							? { htmlInput: { min: 0, step: "any", inputMode: "decimal" } }
							: {}),
						...(date ? { inputLabel: { shrink: true } } : {}),
					}}
					value={field.value}
					onChange={(e) => {
						field.onChange(e);
						clearErrors(name);
					}}
					onBlur={field.onBlur}
					name={field.name}
					inputRef={field.ref}
					error={Boolean(fieldState.error)}
					helperText={fieldState.error?.message ?? helperText}
				/>
			)}
		/>
	);
}

function ApplicationSelectField({
	name,
	label,
	control,
	clearErrors,
	options,
	placeholder,
}: FieldControlProps & {
	name: TextFieldName;
	label: string;
	options: string[];
	placeholder: string;
}) {
	const labelId = `apply-course-${name}-label`;
	return (
		<Controller
			name={name}
			control={control}
			render={({ field, fieldState }) => (
				<FormControl
					fullWidth
					required
					error={Boolean(fieldState.error)}
					variant="outlined"
				>
					<InputLabel id={labelId} shrink>
						{label}
					</InputLabel>
					<Select
						labelId={labelId}
						id={`apply-course-${name}`}
						label={label}
						value={field.value}
						onChange={(e: SelectChangeEvent<string>) => {
							field.onChange(e.target.value);
							clearErrors(name);
						}}
						onBlur={field.onBlur}
						name={field.name}
						inputRef={field.ref}
						displayEmpty
						renderValue={(selected) =>
							selected ? (
								selected
							) : (
								<Typography component="span" sx={{ color: "text.secondary" }}>
									{placeholder}
								</Typography>
							)
						}
						MenuProps={{ ...dialogSelectMenuProps }}
					>
						{options.map((option) => (
							<MenuItem key={option} value={option}>
								{option}
							</MenuItem>
						))}
					</Select>
					{fieldState.error && (
						<FormHelperText>{fieldState.error.message}</FormHelperText>
					)}
				</FormControl>
			)}
		/>
	);
}

/** Yes / No question shown as two radio buttons. */
function ApplicationYesNoField({
	name,
	label,
	control,
	clearErrors,
}: FieldControlProps & { name: TextFieldName; label: string }) {
	return (
		<Controller
			name={name}
			control={control}
			render={({ field, fieldState }) => (
				<FormControl
					required
					error={Boolean(fieldState.error)}
					component="fieldset"
				>
					<FormLabel
						component="legend"
						sx={{ color: "#1A1D21", fontSize: 15, mb: 0.5, lineHeight: 1.5 }}
					>
						{label}
					</FormLabel>
					<RadioGroup
						row
						name={field.name}
						value={field.value}
						onChange={(e) => {
							field.onChange(e.target.value);
							clearErrors(name);
						}}
						onBlur={field.onBlur}
					>
						{YES_NO.map((option, index) => (
							<FormControlLabel
								key={option}
								value={option}
								label={option}
								control={<Radio inputRef={index === 0 ? field.ref : undefined} />}
							/>
						))}
					</RadioGroup>
					{fieldState.error && (
						<FormHelperText sx={{ mx: 0 }}>{fieldState.error.message}</FormHelperText>
					)}
				</FormControl>
			)}
		/>
	);
}

function SectionHeading({ children }: { children: React.ReactNode }) {
	return (
		<Grid size={{ xs: 12 }}>
			<Typography
				sx={{
					mt: 1,
					pt: 2,
					borderTop: "1px solid #E2E8F0",
					fontSize: 13,
					fontWeight: 700,
					letterSpacing: "0.08em",
					textTransform: "uppercase",
					color: "#0D5C8F",
				}}
			>
				{children}
			</Typography>
		</Grid>
	);
}

/** Shown on every form when the date of birth makes the applicant under 18. */
function GuardianSection(props: FieldControlProps) {
	return (
		<Grid size={{ xs: 12 }}>
			<Box
				sx={{
					p: { xs: 2, md: 2.5 },
					borderRadius: 2,
					bgcolor: "#F8FAFC",
					border: "1px solid #E2E8F0",
				}}
			>
				<Alert severity="info" sx={{ mb: 2 }}>
					The applicant is under 18, so we also need a parent or legal
					guardian&apos;s details and consent.
				</Alert>
				<Grid container spacing={2}>
					<Grid size={{ xs: 12 }}>
						<ApplicationTextField
							{...props}
							name="guardianName"
							label={guardianLabels.guardianName}
						/>
					</Grid>
					<Grid size={{ xs: 12, sm: 6 }}>
						<ApplicationTextField
							{...props}
							name="guardianPhone"
							label={guardianLabels.guardianPhone}
							type="tel"
							placeholder="+91 98765 43210"
						/>
					</Grid>
					<Grid size={{ xs: 12, sm: 6 }}>
						<ApplicationTextField
							{...props}
							name="guardianEmail"
							label={guardianLabels.guardianEmail}
							type="email"
							placeholder="parent@example.com"
						/>
					</Grid>
					<Grid size={{ xs: 12 }}>
						<Controller
							name="guardianConsent"
							control={props.control}
							render={({ field, fieldState }) => (
								<FormControl required error={Boolean(fieldState.error)}>
									<FormControlLabel
										label={GUARDIAN_CONSENT_TEXT}
										control={
											<Checkbox
												checked={field.value === "Yes"}
												onChange={(e) => {
													field.onChange(e.target.checked ? "Yes" : "");
													props.clearErrors("guardianConsent");
												}}
												onBlur={field.onBlur}
												name={field.name}
												inputRef={field.ref}
											/>
										}
									/>
									<FormHelperText sx={{ mx: 0 }}>
										{fieldState.error?.message ??
											"We'll follow up with them by email to confirm."}
									</FormHelperText>
								</FormControl>
							)}
						/>
					</Grid>
				</Grid>
			</Box>
		</Grid>
	);
}

/** Optional flight-log picker (IGC / GPX / KML / KMZ / CSV). */
function FlightLogUpload({
	files,
	onChange,
	disabled,
}: {
	files: File[];
	onChange: (files: File[]) => void;
	disabled?: boolean;
}) {
	const [error, setError] = useState<string | null>(null);

	const handleSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
		const picked = Array.from(event.target.files ?? []);
		// Allow choosing the same file again after removing it.
		event.target.value = "";
		if (picked.length === 0) return;

		const isDuplicate = (file: File) =>
			files.some((f) => f.name === file.name && f.size === file.size);
		const next = [...files, ...picked.filter((file) => !isDuplicate(file))];
		const problem = validateFlightLogs(next);
		if (problem) {
			setError(problem);
			return;
		}
		setError(null);
		onChange(next);
	};

	return (
		<Box>
			<Typography sx={{ fontWeight: 600, color: "#1A1D21", mb: 0.5 }}>
				Flight logs (optional)
			</Typography>
			<Typography sx={{ fontSize: 14, color: "#5A6370", mb: 1.5 }}>
				Attach up to {FLIGHT_LOG_MAX_FILES} tracklogs: IGC, GPX, KML, KMZ or
				CSV, {formatFileSize(FLIGHT_LOG_MAX_TOTAL_BYTES)} in total.
			</Typography>
			<Stack
				direction="row"
				spacing={1}
				useFlexGap
				sx={{ flexWrap: "wrap", alignItems: "center" }}
			>
				<Button
					component="label"
					variant="outlined"
					startIcon={<UploadFileIcon />}
					disabled={disabled || files.length >= FLIGHT_LOG_MAX_FILES}
					sx={{ textTransform: "none" }}
				>
					Choose files
					<input
						hidden
						type="file"
						multiple
						accept={FLIGHT_LOG_ACCEPT}
						onChange={handleSelect}
						aria-label="Choose flight log files"
					/>
				</Button>
				{files.map((file) => (
					<Chip
						key={`${file.name}-${file.size}`}
						label={`${file.name} (${formatFileSize(file.size)})`}
						onDelete={
							disabled
								? undefined
								: () => {
										setError(null);
										onChange(files.filter((f) => f !== file));
									}
						}
						sx={{ maxWidth: "100%" }}
					/>
				))}
			</Stack>
			{error && (
				<FormHelperText error sx={{ mt: 1 }}>
					{error}
				</FormHelperText>
			)}
		</Box>
	);
}

type ExperienceFormProps = FieldControlProps & {
	flightLogs: File[];
	onFlightLogsChange: (files: File[]) => void;
	submitting: boolean;
};

/** Flying-experience questions for courses that use the "Pilot" form (XC). */
function PilotApplicationFields({
	flightLogs,
	onFlightLogsChange,
	submitting,
	...props
}: ExperienceFormProps) {
	const label = (name: ExperienceField) => experienceLabel(name, "Pilot");
	return (
		<>
			<SectionHeading>Flying experience</SectionHeading>
			<Grid size={{ xs: 12, sm: 4 }}>
				<ApplicationTextField {...props} name="totalHours" label={label("totalHours")} numeric />
			</Grid>
			<Grid size={{ xs: 12, sm: 4 }}>
				<ApplicationTextField
					{...props}
					name="thermalHours"
					label={label("thermalHours")}
					numeric
					helperText="Enter 0 if none."
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 4 }}>
				<ApplicationTextField
					{...props}
					name="dynamicHours"
					label={label("dynamicHours")}
					numeric
					helperText="Enter 0 if none."
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationTextField
					{...props}
					name="sitesFlown"
					label={label("sitesFlown")}
					multiline
					rows={2}
					placeholder="e.g. Bir Billing, Kamshet, Sangla"
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationTextField
					{...props}
					name="wingModel"
					label={label("wingModel")}
					placeholder="e.g. Ozone Rush 6"
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationSelectField
					{...props}
					name="wingCertification"
					label={label("wingCertification")}
					options={wingCertifications}
					placeholder="Select certification"
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationTextField
					{...props}
					name="equipment"
					label={label("equipment")}
					placeholder="e.g. Advance Lightness 3 harness, front-mounted reserve, XC vario"
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationSelectField
					{...props}
					name="ippiLevel"
					label={label("ippiLevel")}
					options={ippiLevels}
					placeholder="Select IPPI level"
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationTextField
					{...props}
					name="license"
					label={label("license")}
					placeholder="e.g. ACI national license"
					helperText='Write "None" if you don’t hold one.'
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationTextField
					{...props}
					name="previousCourses"
					label={label("previousCourses")}
					multiline
					rows={2}
					placeholder="e.g. P1+P2, ABC Paragliding School, 2023"
					helperText='Course, school and year. Write "None" if not applicable.'
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<FlightLogUpload
					files={flightLogs}
					onChange={onFlightLogsChange}
					disabled={submitting}
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationTextField
					{...props}
					name="goals"
					label={label("goals")}
					multiline
					rows={3}
					helperText="Please write at least 15 characters."
				/>
			</Grid>
		</>
	);
}

/** SIV form: Sunidhi's SIV questions merged with the XC flying-experience questions. */
function SivApplicationFields({
	flightLogs,
	onFlightLogsChange,
	submitting,
	sivBefore,
	hasInjury,
	...props
}: ExperienceFormProps & { sivBefore: string; hasInjury: string }) {
	const label = (name: ExperienceField) => experienceLabel(name, "SIV");
	return (
		<>
			<SectionHeading>Flying experience</SectionHeading>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationTextField
					{...props}
					name="license"
					label={label("license")}
					placeholder="e.g. ACI license, P3"
					helperText='Write "None" if you don’t hold one.'
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationSelectField
					{...props}
					name="ippiLevel"
					label={label("ippiLevel")}
					options={ippiLevels}
					placeholder="Select IPPI level"
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 4 }}>
				<ApplicationTextField {...props} name="totalHours" label={label("totalHours")} numeric />
			</Grid>
			<Grid size={{ xs: 12, sm: 4 }}>
				<ApplicationTextField
					{...props}
					name="thermalHours"
					label={label("thermalHours")}
					numeric
					helperText="Enter 0 if none."
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 4 }}>
				<ApplicationTextField
					{...props}
					name="dynamicHours"
					label={label("dynamicHours")}
					numeric
					helperText="Enter 0 if none."
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationTextField
					{...props}
					name="sitesFlown"
					label={label("sitesFlown")}
					multiline
					rows={2}
					placeholder="e.g. Bir Billing, Kamshet, Sangla"
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationTextField
					{...props}
					name="previousCourses"
					label={label("previousCourses")}
					multiline
					rows={2}
					placeholder="e.g. P1+P2+P3, ABC Paragliding School, 2023"
					helperText='Course, school and year. Write "None" if not applicable.'
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationYesNoField {...props} name="sivBefore" label={label("sivBefore")} />
			</Grid>
			{sivBefore === "Yes" && (
				<Grid size={{ xs: 12 }}>
					<ApplicationTextField
						{...props}
						name="sivBeforeDetails"
						label={label("sivBeforeDetails")}
						placeholder="e.g. March 2024 at Lake Annecy"
					/>
				</Grid>
			)}

			<SectionHeading>Equipment</SectionHeading>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationTextField
					{...props}
					name="wingModel"
					label={label("wingModel")}
					placeholder="e.g. Ozone Rush 6, size MS"
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationSelectField
					{...props}
					name="wingCertification"
					label={label("wingCertification")}
					options={wingCertifications}
					placeholder="Select certification"
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationTextField
					{...props}
					name="harness"
					label={label("harness")}
					placeholder="e.g. Advance Lightness 3"
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationTextField
					{...props}
					name="reserve"
					label={label("reserve")}
					placeholder="e.g. Gin Yeti Cross 2"
				/>
			</Grid>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationTextField
					{...props}
					name="reserveRepackDate"
					label={label("reserveRepackDate")}
					date
				/>
			</Grid>

			<SectionHeading>Health &amp; safety</SectionHeading>
			<Grid size={{ xs: 12, sm: 6 }}>
				<ApplicationSelectField
					{...props}
					name="fitnessLevel"
					label={label("fitnessLevel")}
					options={FITNESS_LEVELS}
					placeholder="Select fitness level"
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationYesNoField {...props} name="hasInjury" label={label("hasInjury")} />
			</Grid>
			{hasInjury === "Yes" && (
				<Grid size={{ xs: 12 }}>
					<ApplicationTextField
						{...props}
						name="injuryDetails"
						label={label("injuryDetails")}
						multiline
						rows={3}
					/>
				</Grid>
			)}

			<SectionHeading>Flight logs &amp; goals</SectionHeading>
			<Grid size={{ xs: 12 }}>
				<FlightLogUpload
					files={flightLogs}
					onChange={onFlightLogsChange}
					disabled={submitting}
				/>
			</Grid>
			<Grid size={{ xs: 12 }}>
				<ApplicationTextField
					{...props}
					name="goals"
					label={label("goals")}
					multiline
					rows={3}
					helperText="Please write at least 15 characters."
				/>
			</Grid>
		</>
	);
}

function ApplyCourseDialog({
	course,
	open,
	onClose,
	onBack,
}: {
	course: Course | null;
	open: boolean;
	onClose: () => void;
	onBack: () => void;
}) {
	const theme = useTheme();
	const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
	const { control, handleSubmit, reset, setError, clearErrors } =
		useForm<ApplicationForm>({
			defaultValues: emptyForm,
		});
	const [submitted, setSubmitted] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [flightLogs, setFlightLogs] = useState<File[]>([]);
	const [dob, sivBefore, hasInjury] = useWatch({
		control,
		name: ["dob", "sivBefore", "hasInjury"],
	});

	if (!course) return null;

	const batchOptions = course.schedule?.sessions ?? [];
	const formType = toApplicationFormType(course.applicationForm);
	const isExperience = isExperienceForm(formType);
	const showGuardian = isMinor(dob);

	const onSubmit: SubmitHandler<ApplicationForm> = async (data) => {
		if (submitting) return;

		const validationErrors = validateApplicationForm(data, formType);
		const invalidKeys = Object.keys(
			validationErrors,
		) as (keyof ApplicationForm)[];
		if (invalidKeys.length > 0) {
			for (const key of invalidKeys) {
				const msg = validationErrors[key];
				if (msg) {
					setError(key, { type: "manual", message: msg });
				}
			}
			return;
		}

		setSubmitting(true);
		setErrorMessage(null);

		const payload = {
			course: {
				title: course.title,
				duration: course.duration,
				venue: course.venue,
				cost: course.cost,
			},
			formType,
			application: pickApplicationFields(data, formType),
		};

		try {
			let requestInit: RequestInit;
			if (isExperience) {
				// Pilot and SIV forms can carry flight-log files, so they go as multipart form data.
				const formData = new FormData();
				formData.append("payload", JSON.stringify(payload));
				for (const file of flightLogs) {
					formData.append("flightLogs", file, file.name);
				}
				requestInit = { method: "POST", body: formData };
			} else {
				requestInit = {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(payload),
				};
			}

			const response = await fetch("/api/apply-course", requestInit);

			const parsed = (await response.json().catch(() => ({}))) as {
				ok?: boolean;
				error?: string;
			};

			if (!response.ok || !parsed.ok) {
				throw new Error(
					parsed.error ?? "Something went wrong. Please try again.",
				);
			}

			setSubmitted(true);
		} catch (error) {
			setErrorMessage(
				error instanceof Error
					? error.message
					: "Something went wrong. Please try again.",
			);
		} finally {
			setSubmitting(false);
		}
	};

	const handleClose = () => {
		reset(emptyForm);
		setSubmitted(false);
		setSubmitting(false);
		setErrorMessage(null);
		setFlightLogs([]);
		onClose();
	};

	const handleBack = () => {
		reset(emptyForm);
		setSubmitted(false);
		setSubmitting(false);
		setErrorMessage(null);
		setFlightLogs([]);
		onBack();
	};

	return (
		<Dialog
			open={open}
			onClose={handleClose}
			maxWidth="md"
			fullWidth
			fullScreen={fullScreen}
			scroll="paper"
			slotProps={{
				paper: {
					sx: {
						borderRadius: { xs: 0, sm: 3 },
						display: "flex",
						flexDirection: "column",
					},
				},
			}}
		>
			<Box
				sx={{
					position: "relative",
					px: { xs: 3, md: 4 },
					pt: { xs: 3, md: 4 },
					pb: 2,
					background:
						"linear-gradient(135deg, rgba(13, 92, 143, 0.06) 0%, rgba(19, 97, 175, 0.06) 100%)",
					borderBottom: "1px solid #E2E8F0",
					flexShrink: 0,
				}}
			>
				<IconButton
					onClick={handleClose}
					aria-label="Close"
					sx={{
						position: "absolute",
						top: 12,
						right: 12,
						color: "#5A6370",
					}}
				>
					<CloseIcon />
				</IconButton>
				<Typography
					sx={{
						fontSize: 12,
						color: "#0D5C8F",
						textTransform: "uppercase",
						letterSpacing: "0.08em",
						fontWeight: 700,
						mb: 0.5,
					}}
				>
					Apply for
				</Typography>
				<Typography
					variant="h4"
					sx={{
						color: "#1A1D21",
						fontSize: { xs: 22, md: 26 },
						fontWeight: 700,
						fontFamily: "var(--font-outfit)",
					}}
				>
					{course.title}
				</Typography>
			</Box>

			<DialogContent sx={{ p: { xs: 3, md: 4 }, flex: 1, overflowY: "auto" }}>
				{submitted ? (
					<Stack
						spacing={2}
						alignItems="center"
						sx={{ py: 4, textAlign: "center" }}
					>
						<Typography variant="h5" sx={{ color: "#0a5b2f", fontWeight: 700 }}>
							Application received!
						</Typography>
						<Typography sx={{ color: "#5A6370", maxWidth: 420 }}>
							Thanks for applying to {course.title}. We&apos;ve received your
							details and will get back to you within 24 hours to confirm the
							next steps.
						</Typography>
						<Button
							variant="contained"
							onClick={handleClose}
							sx={{ mt: 2, textTransform: "none" }}
						>
							Close
						</Button>
					</Stack>
				) : (
					<Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
						<Stack spacing={2.5}>
							<Grid container spacing={2}>
								<Grid size={{ xs: 12, sm: 6 }}>
									<Controller
										name="fullName"
										control={control}
										render={({ field, fieldState }) => (
											<TextField
												label="Full Name"
												fullWidth
												required
												autoComplete="name"
												value={field.value}
												onChange={(e) => {
													field.onChange(e);
													clearErrors("fullName");
												}}
												onBlur={field.onBlur}
												name={field.name}
												inputRef={field.ref}
												error={Boolean(fieldState.error)}
												helperText={fieldState.error?.message}
											/>
										)}
									/>
								</Grid>
								<Grid size={{ xs: 12, sm: 6 }}>
									<Controller
										name="dob"
										control={control}
										render={({ field, fieldState }) => (
											<TextField
												label="Date of Birth"
												type="date"
												fullWidth
												required
												value={field.value}
												onChange={(e) => {
													field.onChange(e);
													clearErrors("dob");
												}}
												onBlur={field.onBlur}
												name={field.name}
												inputRef={field.ref}
												error={Boolean(fieldState.error)}
												helperText={fieldState.error?.message}
												slotProps={{ inputLabel: { shrink: true } }}
											/>
										)}
									/>
								</Grid>
								{showGuardian && (
									<GuardianSection control={control} clearErrors={clearErrors} />
								)}
								<Grid size={{ xs: 12, sm: 6 }}>
									<Controller
										name="email"
										control={control}
										render={({ field, fieldState }) => (
											<TextField
												label="Email Address"
												type="email"
												placeholder="you@example.com"
												fullWidth
												required
												autoComplete="email"
												value={field.value}
												onChange={(e) => {
													field.onChange(e);
													clearErrors("email");
												}}
												onBlur={field.onBlur}
												name={field.name}
												inputRef={field.ref}
												error={Boolean(fieldState.error)}
												helperText={fieldState.error?.message}
											/>
										)}
									/>
								</Grid>
								<Grid size={{ xs: 12, sm: 6 }}>
									<Controller
										name="phone"
										control={control}
										render={({ field, fieldState }) => (
											<TextField
												label="Phone Number"
												placeholder="+91 98765 43210"
												fullWidth
												required
												type="tel"
												autoComplete="tel"
												value={field.value}
												onChange={(e) => {
													field.onChange(e);
													clearErrors("phone");
												}}
												onBlur={field.onBlur}
												name={field.name}
												inputRef={field.ref}
												error={Boolean(fieldState.error)}
												helperText={fieldState.error?.message}
											/>
										)}
									/>
								</Grid>
								<Grid size={{ xs: 12, sm: 6 }}>
									<Controller
										name="nationality"
										control={control}
										render={({ field, fieldState }) => (
											<TextField
												label="Nationality"
												fullWidth
												required
												autoComplete="country"
												value={field.value}
												onChange={(e) => {
													field.onChange(e);
													clearErrors("nationality");
												}}
												onBlur={field.onBlur}
												name={field.name}
												inputRef={field.ref}
												error={Boolean(fieldState.error)}
												helperText={fieldState.error?.message}
											/>
										)}
									/>
								</Grid>
								<Grid size={{ xs: 12, sm: 6 }}>
									<Controller
										name="weight"
										control={control}
										render={({ field, fieldState }) => (
											<TextField
												label="Weight (kg)"
												type="number"
												fullWidth
												required
												inputProps={{ min: 25, max: 250, step: "any" }}
												value={field.value}
												onChange={(e) => {
													field.onChange(e);
													clearErrors("weight");
												}}
												onBlur={field.onBlur}
												name={field.name}
												inputRef={field.ref}
												error={Boolean(fieldState.error)}
												helperText={fieldState.error?.message}
											/>
										)}
									/>
								</Grid>

								<Grid size={{ xs: 12 }}>
									<Controller
										name="batch"
										control={control}
										render={({ field, fieldState }) => (
											<FormControl
												fullWidth
												required
												error={Boolean(fieldState.error)}
												variant="outlined"
											>
												<InputLabel id="apply-course-batch-label" shrink>
													Which batch are you applying for?
												</InputLabel>
												<Select
													labelId="apply-course-batch-label"
													id="apply-course-batch"
													label="Which batch are you applying for?"
													value={field.value}
													onChange={(e: SelectChangeEvent<string>) => {
														field.onChange(e.target.value);
														clearErrors("batch");
													}}
													onBlur={field.onBlur}
													name={field.name}
													inputRef={field.ref}
													displayEmpty
													renderValue={(selected) => {
														if (!selected) {
															return (
																<Typography
																	component="span"
																	sx={{ color: "text.secondary" }}
																>
																	Select a batch
																</Typography>
															);
														}
														return selected;
													}}
													MenuProps={{ ...dialogSelectMenuProps }}
												>
													{batchOptions.length === 0 ? (
														<MenuItem value="Flexible / TBD">
															Flexible / TBD
														</MenuItem>
													) : (
														[
															...batchOptions.map((batch) => (
																<MenuItem key={batch} value={batch}>
																	{batch}
																</MenuItem>
															)),
															<MenuItem key="not-sure" value="Not sure yet">
																Not sure yet
															</MenuItem>,
														]
													)}
												</Select>
												{(fieldState.error != null ||
													batchOptions.length === 0) && (
													<FormHelperText error={Boolean(fieldState.error)}>
														{fieldState.error?.message ??
															"Dates TBD — we'll confirm available batches with you"}
													</FormHelperText>
												)}
											</FormControl>
										)}
									/>
								</Grid>

								{formType === "Pilot" ? (
									<PilotApplicationFields
										control={control}
										clearErrors={clearErrors}
										flightLogs={flightLogs}
										onFlightLogsChange={setFlightLogs}
										submitting={submitting}
									/>
								) : formType === "SIV" ? (
									<SivApplicationFields
										control={control}
										clearErrors={clearErrors}
										flightLogs={flightLogs}
										onFlightLogsChange={setFlightLogs}
										submitting={submitting}
										sivBefore={sivBefore}
										hasInjury={hasInjury}
									/>
								) : (
									<>
										<Grid size={{ xs: 12, sm: 6 }}>
											<Controller
												name="education"
												control={control}
												render={({ field, fieldState }) => (
													<TextField
														label="Education"
														placeholder="e.g. B.Tech (CSE), BA, etc."
														fullWidth
														required
														value={field.value}
														onChange={(e) => {
															field.onChange(e);
															clearErrors("education");
														}}
														onBlur={field.onBlur}
														name={field.name}
														inputRef={field.ref}
														error={Boolean(fieldState.error)}
														helperText={fieldState.error?.message}
													/>
												)}
											/>
										</Grid>
										<Grid size={{ xs: 12, sm: 6 }}>
											<Controller
												name="fitnessLevel"
												control={control}
												render={({ field, fieldState }) => (
													<FormControl
														fullWidth
														required
														error={Boolean(fieldState.error)}
														variant="outlined"
													>
														<InputLabel id="apply-course-fitness-label" shrink>
															Fitness Level
														</InputLabel>
														<Select
															labelId="apply-course-fitness-label"
															id="apply-course-fitness"
															label="Fitness Level"
															value={field.value}
															onChange={(e: SelectChangeEvent<string>) => {
																field.onChange(e.target.value);
																clearErrors("fitnessLevel");
															}}
															onBlur={field.onBlur}
															name={field.name}
															inputRef={field.ref}
															displayEmpty
															renderValue={(selected) => {
																if (!selected) {
																	return (
																		<Typography
																			component="span"
																			sx={{ color: "text.secondary" }}
																		>
																			Select fitness level
																		</Typography>
																	);
																}
																return selected;
															}}
															MenuProps={{ ...dialogSelectMenuProps }}
														>
															{fitnessLevels.map((level) => (
																<MenuItem key={level} value={level}>
																	{level}
																</MenuItem>
															))}
														</Select>
														{fieldState.error && (
															<FormHelperText>
																{fieldState.error.message}
															</FormHelperText>
														)}
													</FormControl>
												)}
											/>
										</Grid>

										<Grid size={{ xs: 12 }}>
											<Controller
												name="sportsHistory"
												control={control}
												render={({ field, fieldState }) => (
													<TextField
														label="Sports or adventure sports played in the past"
														fullWidth
														required
														multiline
														rows={2}
														value={field.value}
														onChange={(e) => {
															field.onChange(e);
															clearErrors("sportsHistory");
														}}
														onBlur={field.onBlur}
														name={field.name}
														inputRef={field.ref}
														error={Boolean(fieldState.error)}
														helperText={
															fieldState.error?.message ??
															'Use at least 5 characters; use "None" if applicable.'
														}
													/>
												)}
											/>
										</Grid>
										<Grid size={{ xs: 12 }}>
											<Controller
												name="coordinationActivities"
												control={control}
												render={({ field, fieldState }) => (
													<TextField
														label="Activities that include coordination (Dance, Yoga, Pilates, etc.)"
														fullWidth
														required
														multiline
														rows={2}
														value={field.value}
														onChange={(e) => {
															field.onChange(e);
															clearErrors("coordinationActivities");
														}}
														onBlur={field.onBlur}
														name={field.name}
														inputRef={field.ref}
														error={Boolean(fieldState.error)}
														helperText={
															fieldState.error?.message ??
															'Use at least 5 characters; use "None" if not applicable.'
														}
													/>
												)}
											/>
										</Grid>

										<Grid size={{ xs: 12 }}>
											<Controller
												name="fearHandling"
												control={control}
												render={({ field, fieldState }) => (
													<FormControl
														fullWidth
														required
														error={Boolean(fieldState.error)}
														variant="outlined"
													>
														<InputLabel id="apply-course-fear-label" shrink>
															How well do you think you handle fear?
														</InputLabel>
														<Select
															labelId="apply-course-fear-label"
															id="apply-course-fear"
															label="How well do you think you handle fear?"
															value={field.value}
															onChange={(e: SelectChangeEvent<string>) => {
																field.onChange(e.target.value);
																clearErrors("fearHandling");
															}}
															onBlur={field.onBlur}
															name={field.name}
															inputRef={field.ref}
															displayEmpty
															renderValue={(selected) => {
																if (!selected) {
																	return (
																		<Typography
																			component="span"
																			sx={{ color: "text.secondary" }}
																		>
																			Select an option
																		</Typography>
																	);
																}
																return selected;
															}}
															MenuProps={{ ...dialogSelectMenuProps }}
														>
															{fearHandlingOptions.map((option) => (
																<MenuItem key={option} value={option}>
																	{option}
																</MenuItem>
															))}
														</Select>
														{fieldState.error && (
															<FormHelperText>
																{fieldState.error.message}
															</FormHelperText>
														)}
													</FormControl>
												)}
											/>
										</Grid>

										<Grid size={{ xs: 12 }}>
											<Controller
												name="motivation"
												control={control}
												render={({ field, fieldState }) => (
													<TextField
														label="Motivation for getting into paragliding"
														fullWidth
														multiline
														rows={3}
														required
														value={field.value}
														onChange={(e) => {
															field.onChange(e);
															clearErrors("motivation");
														}}
														onBlur={field.onBlur}
														name={field.name}
														inputRef={field.ref}
														error={Boolean(fieldState.error)}
														helperText={
															fieldState.error?.message ??
															"Please write at least 15 characters."
														}
													/>
												)}
											/>
										</Grid>
									</>
								)}
							</Grid>

							{errorMessage && (
								<Alert severity="error" onClose={() => setErrorMessage(null)}>
									{errorMessage}
								</Alert>
							)}

							<Box
								sx={{
									pt: 2,
									borderTop: "1px solid #E2E8F0",
									display: "flex",
									flexDirection: { xs: "column", sm: "row" },
									justifyContent: "space-between",
									alignItems: { xs: "stretch", sm: "center" },
									gap: 2,
								}}
							>
								<Button
									variant="text"
									onClick={handleBack}
									disabled={submitting}
									sx={{ color: "#5A6370", textTransform: "none" }}
								>
									← Back to course details
								</Button>
								<Button
									type="submit"
									variant="contained"
									size="large"
									disabled={submitting}
									endIcon={
										submitting ? (
											<CircularProgress size={18} sx={{ color: "inherit" }} />
										) : (
											<SendIcon />
										)
									}
									sx={{
										px: 4,
										py: 1.25,
										textTransform: "none",
										fontWeight: 600,
									}}
								>
									{submitting ? "Submitting…" : "Submit Application"}
								</Button>
							</Box>
						</Stack>
					</Box>
				)}
			</DialogContent>
		</Dialog>
	);
}

export default function CoursesSection() {
	const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
	const [detailsOpen, setDetailsOpen] = useState(false);
	const [applyOpen, setApplyOpen] = useState(false);

	const handleViewDetails = (course: Course) => {
		setSelectedCourse(course);
		setDetailsOpen(true);
	};

	const handleApply = () => {
		setDetailsOpen(false);
		setApplyOpen(true);
	};

	const handleBackToDetails = () => {
		setApplyOpen(false);
		setDetailsOpen(true);
	};

	return (
		<Box
			component="section"
			id="courses"
			sx={{
				position: "relative",
				bgcolor: "#F8FAFC",
				px: { xs: 2, md: 4 },
				py: { xs: 8, md: 12 },
			}}
		>
			<Box
				sx={{
					position: "absolute",
					top: 0,
					left: 0,
					right: 0,
					height: 400,
					background:
						"linear-gradient(180deg, rgba(13, 92, 143, 0.03) 0%, transparent 100%)",
					pointerEvents: "none",
				}}
			/>

			<Stack
				spacing={6}
				sx={{ maxWidth: 1200, mx: "auto", position: "relative", zIndex: 1 }}
			>
				<Stack
					direction={{ xs: "column", md: "row" }}
					spacing={3}
					alignItems={{ xs: "flex-start", md: "flex-end" }}
					justifyContent="space-between"
				>
					<Box>
						<Chip
							label={coursesContent.badge}
							sx={{
								bgcolor: "rgba(13, 92, 143, 0.1)",
								color: "#0D5C8F",
								fontWeight: 600,
								fontSize: 13,
								mb: 2,
							}}
						/>
						<Typography variant="h2" sx={{ color: "#1A1D21", mb: 1 }}>
							{coursesContent.title}
						</Typography>
						<Typography sx={{ color: "#5A6370", maxWidth: 500 }}>
							{coursesContent.description}
						</Typography>
					</Box>
					{/* <Button
						variant="outlined"
						sx={{
							borderColor: "#0D5C8F",
							color: "#0D5C8F",
							borderWidth: 2,
							"&:hover": {
								borderWidth: 2,
								bgcolor: "rgba(13, 92, 143, 0.05)",
							},
						}}
					>
						View All Courses
					</Button> */}
				</Stack>

				<Grid container spacing={3}>
					{coursesContent.items.map((course) => (
						<Grid size={{ xs: 12, sm: 6, lg: 4 }} key={course.title}>
							<CourseCard
								course={course as Course}
								onViewDetails={handleViewDetails}
							/>
						</Grid>
					))}
				</Grid>
			</Stack>

			<CourseDetailsDialog
				course={selectedCourse}
				open={detailsOpen}
				onClose={() => setDetailsOpen(false)}
				onApply={handleApply}
			/>
			<ApplyCourseDialog
				course={selectedCourse}
				open={applyOpen}
				onClose={() => setApplyOpen(false)}
				onBack={handleBackToDetails}
			/>
		</Box>
	);
}
