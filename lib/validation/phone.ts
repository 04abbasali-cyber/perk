/**
 * Mobile numbers for Canada and the US (+1 only). Anything else is refused before a text is sent, which
 * also keeps SMS-pumping fraud (codes sent to premium numbers abroad) off the bill.
 */

/** Toll-free and premium area codes: not mobiles, and favourite targets of SMS fraud. */
const BLOCKED_AREA_CODES = new Set(["800", "833", "844", "855", "866", "877", "888", "900"]);

/** "(613) 555-0142", "613.555.0142", "+1 613 555 0142" → "+16135550142". Null when it isn't a +1 mobile-shaped number. */
export function parsePhone(input: string): string | null {
  const raw = input.trim();
  if (!raw || /[a-z]/i.test(raw)) return null;
  // A + that isn't +1 means another country.
  if (raw.startsWith("+") && !/^\+\s*1/.test(raw)) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  const area = digits.slice(0, 3);
  const exchange = digits.slice(3, 6);
  // NANP: area code and exchange both start 2-9; N11 codes (411, 911…) aren't numbers.
  if (!/^[2-9]/.test(area) || !/^[2-9]/.test(exchange)) return null;
  if (area[1] === "1" && area[2] === "1") return null;
  if (BLOCKED_AREA_CODES.has(area)) return null;
  return `+1${digits}`;
}

/** "+16135550142" → "(613) 555-0142". */
export function formatPhone(e164: string): string {
  const d = e164.replace(/^\+1/, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : e164;
}

/** Tidies a number while it's typed: "6135550" → "(613) 555-0". Other countries and extra digits are left as typed. */
export function formatPhoneTyping(input: string): string {
  if (/^\s*\+/.test(input) && !/^\s*\+\s*1/.test(input)) return input;
  let d = input.replace(/\D/g, "");
  if (d.startsWith("1")) d = d.slice(1);
  if (d.length > 10) return input;
  // No trailing bracket, space or dash, so backspace always removes a digit.
  if (d.length === 0) return /^\s*\+/.test(input) ? input : "";
  if (d.length <= 3) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** "+16135550142" → "(•••) •••-0142", for pages a stranger might see. */
export function maskPhone(e164: string): string {
  return `(•••) •••-${e164.slice(-4)}`;
}

/** A texted code: exactly six digits once spaces are taken out. */
export function parseCode(input: string): string | null {
  const d = input.replace(/\s/g, "");
  return /^\d{6}$/.test(d) ? d : null;
}
