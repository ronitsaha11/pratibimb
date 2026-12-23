/**
 * THE FIXED WORD LIST — the only text a frame may show until name detection is adopted (ADR-0019 §2.1).
 *
 * D1 and D2 cannot recognise a person's name in running text, so "passes the detectors" is not yet a
 * reason to reveal anything. Membership of this list is. A label is revealed because these exact words
 * were written here by us, never because nothing objected to it.
 *
 * WHAT MAY BE ADDED: ordinary form vocabulary. Never a person, a place, an organisation, or a word
 * that is also a common name. "Grant", "Mark" and "Will" are deliberately absent.
 */
/** What a control does. A visual target may carry one of these, and nothing else (ADR-0020 §2.2). */
const ACTIONS = [
  "Submit", "Next", "Continue", "Back", "Previous", "Cancel", "Close", "Save", "Edit", "Search", "Clear", "Reset",
  "Apply", "Confirm", "Proceed", "Upload", "Download", "Print", "Login", "Log in", "Sign in", "Log out", "Sign out",
  "Register", "Verify", "Send OTP", "Resend OTP", "Pay now", "Yes", "No", "OK", "Select", "Help", "Menu", "Home",
] as const;

const WORDS = [
  ...ACTIONS,
  // Field labels
  "Name", "Full name", "First name", "Middle name", "Last name", "Father's name", "Mother's name",
  "Mobile", "Mobile number", "Phone", "Phone number", "Email", "Email address", "Date of birth", "Age", "Gender",
  "Address", "City", "District", "State", "Country", "PIN code", "Aadhaar number", "PAN", "PAN number",
  "Account number", "IFSC code", "UPI ID", "Vehicle number", "Password", "Username", "OTP", "Captcha",
  "Male", "Female", "Other", "Required", "Optional",
] as const;

/** The whole list, for the planner service, which keeps its own copy and is held equal to it by a test. */
export const LISTED_WORDS: readonly string[] = WORDS;
export const ACTION_WORDS: readonly string[] = ACTIONS;

export type RevealWord = (typeof WORDS)[number];

const BY_KEY: ReadonlyMap<string, RevealWord> = new Map(WORDS.map((word) => [word.toLowerCase(), word]));

/**
 * The list entry `text` IS, or `null`. The whole text, never a part of it.
 *
 * Only case, spacing and a trailing `:` or `*` are forgiven: they are how a form writes the same label.
 * The return value is the list's own string, so page text cannot pass through this function.
 */
export function revealWordFor(text: string): RevealWord | null {
  if (text.length > 200) return null;
  const key = text.replace(/[ \t\r\n\u00a0]+/g, " ").trim().replace(/ ?[:*]+$/, "").toLowerCase();
  return BY_KEY.get(key) ?? null;
}

export type ActionWord = (typeof ACTIONS)[number];
/** `true` when `word` names an action, spelled as the list spells it. */
export const isActionWord = (word: unknown): word is ActionWord => (ACTIONS as readonly unknown[]).includes(word);

/** `true` when `word` is an entry, spelled as the list spells it. */
export const isRevealWord = (word: unknown): word is RevealWord => typeof word === "string" && BY_KEY.get(word.toLowerCase()) === word;
