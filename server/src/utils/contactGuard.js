const PHONE_REGEX = /(?:\+?\d[\d\s-]{8,14}\d)/;
const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

/**
 * Detects if a message contains something that looks like a phone number or email.
 */
export function detectContactLeak(text = "") {
    const hasPhone = PHONE_REGEX.test(text);
    const hasEmail = EMAIL_REGEX.test(text);
    return {
        hasContact: hasPhone || hasEmail,
        hasPhone,
        hasEmail,
        warning: hasPhone || hasEmail
            ? "For your safety, please avoid sharing phone numbers or emails. Use in-app chat and calls instead."
            : null
    };
}
