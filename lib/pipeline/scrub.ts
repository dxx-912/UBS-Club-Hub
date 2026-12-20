/**
 * Hard rule 5: store only public club information. This strips email
 * addresses and phone numbers from text we keep (evidence quotes, form
 * question help text). Names are handled by the extraction prompt.
 */

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g;

export function scrubPersonal(text: string): string {
  return text.replace(EMAIL, "[email removed]").replace(PHONE, "[phone removed]");
}
