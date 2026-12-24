/**
 * The reasoner service's independent tripwire: does a request body carry text shaped like a value
 * the client should never have sent?
 *
 * Metadata-only shapes. Deliberately crude and deliberately not the client's detectors — an
 * independent observer that agreed with the thing it is observing would be worth less. Moved here
 * from `tests/browser/demo/reasoner-service.mjs` unchanged (M20), so the product launcher and the
 * test front share one implementation.
 */
const SHAPES = [
  // Ten digits from 6-9, however they are grouped: "90000 00001", "+91-9000-000-001". The digits may
  // not continue on either side, so a longer number is not cut down to a phone number.
  { class: "PHONE", re: /(?<!\d)(?:(?:\+|00)?91[\s-]{0,2}|0)?[6-9](?:[\s-]?\d){9}(?!\d)/ },
  { class: "AADHAAR", re: /(?<!\d)[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/ },
  { class: "DOB", re: /\b(?:19|20)\d{2}-\d{2}-\d{2}\b/ },
  { class: "PAN", re: /\b[A-Z]{5}\d{4}[A-Z]\b/ },
  { class: "EMAIL", re: /[\w.+-]{1,64}@[\w-]{1,63}\.[a-z]{2,}/i },
  { class: "CARD", re: /(?<!\d)[3-6]\d{3}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{1,4}(?!\d)/ },
  { class: "OTP", re: /\b\d{6}\b/ },
];

/** Classes only. The matched text is never captured, logged or returned. */
export const tripwire = (body) =>
  SHAPES.filter((shape) => shape.re.test(body)).map((shape) => ({ class: shape.class, source: "server-tripwire" }));
