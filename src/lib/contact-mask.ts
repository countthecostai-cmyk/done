/**
 * Hides phone numbers, emails and payment handles (Venmo, Cash App, Zelle,
 * PayPal, ...) so jobs and payments stay on Done.
 *
 * Display-only mirror of mask_contact_info() in
 * supabase/migrations/0017_keep_jobs_on_done.sql. The DATABASE is
 * authoritative: a trigger masks every chat message and task description on
 * write, whatever app sent it. This copy only lets the UI warn the sender
 * before they hit Send. Change both in the same commit.
 */

export const HIDDEN = "[hidden]";

const PATTERNS: Array<[RegExp, string]> = [
  // payment and profile links
  [/(https?:\/\/)?(www\.)?(paypal\.me|venmo\.com|account\.venmo\.com|cash\.app|cash\.me)(\/\S*)?/gi, HIDDEN],
  // emails
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, HIDDEN],
  // spelled-out emails: "name at gmail dot com"
  [
    /[A-Za-z0-9._%+-]+(\s+dot\s+[A-Za-z0-9._%+-]+)*\s*(\(at\)|\[at\]|\s+at\s+)\s*(gmail|yahoo|hotmail|outlook|icloud|aol|protonmail|proton|live|msn)\s*(\.|\(dot\)|\[dot\]|\s+dot\s+)\s*[A-Za-z]{2,4}/gi,
    HIDDEN,
  ],
  // phone numbers: 10-11 digits with any spaces, dots, dashes or brackets
  [/\+?\(?\d([\s.()-]*\d){9,10}/g, HIDDEN],
  // 7-digit local numbers: 555-1234 / 555.1234
  [/(^|[^0-9])\d{3}[.-]\d{4}([^0-9]|$)/g, `$1${HIDDEN}$2`],
  // Cash App $cashtags (a $ followed by a letter, never an amount)
  [/(^|[^A-Za-z0-9])\$[A-Za-z][A-Za-z0-9_]{1,20}/g, `$1${HIDDEN}`],
  // @handles
  [/(^|[^A-Za-z0-9._%+-])@[A-Za-z0-9_.-]{2,30}/g, `$1${HIDDEN}`],
  // payment app names
  [/\b(venmo|cash\s*app|zelle|paypal|apple\s*pay|apple\s*cash|google\s*pay|chime)\b/gi, HIDDEN],
];

export function maskContactInfo(text: string): string {
  let s = text;
  for (const [pattern, replacement] of PATTERNS) s = s.replace(pattern, replacement);
  return s.slice(0, 4000);
}

export function hasContactInfo(text: string): boolean {
  return maskContactInfo(text) !== text;
}
