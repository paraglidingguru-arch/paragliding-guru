/**
 * Parent / legal guardian details, asked on every application form when the
 * date of birth makes the applicant under 18. Shared by the browser form and
 * the API route. Pure functions only — no Node APIs.
 */

export type GuardianFields = {
	guardianName: string;
	guardianPhone: string;
	guardianEmail: string;
	/** "Yes" when the consent box is ticked, otherwise "". */
	guardianConsent: string;
};

export type GuardianField = keyof GuardianFields;

export const emptyGuardianFields: GuardianFields = {
	guardianName: "",
	guardianPhone: "",
	guardianEmail: "",
	guardianConsent: "",
};

export const guardianLabels: Record<GuardianField, string> = {
	guardianName: "Parent / legal guardian name",
	guardianPhone: "Parent / legal guardian phone number",
	guardianEmail: "Parent / legal guardian email",
	guardianConsent: "Parent / legal guardian consent",
};

export const GUARDIAN_CONSENT_TEXT =
	"The parent / legal guardian consents to this application";

export const guardianMaxLength: Record<GuardianField, number> = {
	guardianName: 200,
	guardianPhone: 50,
	guardianEmail: 200,
	guardianConsent: 5,
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Age in whole years on today's date; null if the date is invalid or in the future. */
export function ageInYears(dob: string): number | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
	const birth = new Date(`${dob}T12:00:00`);
	if (Number.isNaN(birth.getTime())) return null;
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const compare = new Date(birth);
	compare.setHours(0, 0, 0, 0);
	if (compare > today) return null;
	let age = today.getFullYear() - birth.getFullYear();
	const monthDiff = today.getMonth() - birth.getMonth();
	if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
		age--;
	}
	return age;
}

/** Under 18 on today's date, worked out from the date of birth. */
export function isMinor(dob: string): boolean {
	const age = ageInYears(dob);
	return age !== null && age < 18;
}

/** Errors for the guardian section (empty object = valid or not needed). */
export function validateGuardianFields(
	form: GuardianFields & { dob: string },
): Partial<Record<GuardianField, string>> {
	const errors: Partial<Record<GuardianField, string>> = {};
	if (!isMinor(form.dob)) return errors;

	const name = form.guardianName.trim();
	if (!name) errors.guardianName = "Parent / guardian name is required.";
	else if (name.length < 2) errors.guardianName = "Please enter at least 2 characters.";

	const phoneDigits = form.guardianPhone.replace(/\D/g, "");
	if (!form.guardianPhone.trim()) {
		errors.guardianPhone = "Parent / guardian phone number is required.";
	} else if (phoneDigits.length < 10) {
		errors.guardianPhone = "Enter a valid number with at least 10 digits.";
	} else if (phoneDigits.length > 15) {
		errors.guardianPhone = "Phone number has too many digits (max 15).";
	}

	const email = form.guardianEmail.trim();
	if (!email) errors.guardianEmail = "Parent / guardian email is required.";
	else if (!EMAIL_REGEX.test(email)) {
		errors.guardianEmail = "Please enter a valid email address.";
	}

	if (form.guardianConsent !== "Yes") {
		errors.guardianConsent = "Please confirm the parent / legal guardian consents.";
	}

	return errors;
}

/** Guardian answers to send — blank unless the applicant is under 18. */
export function pickGuardianAnswers(
	form: GuardianFields & { dob: string },
): GuardianFields {
	if (!isMinor(form.dob)) return { ...emptyGuardianFields };
	return {
		guardianName: form.guardianName,
		guardianPhone: form.guardianPhone,
		guardianEmail: form.guardianEmail,
		guardianConsent: form.guardianConsent,
	};
}
