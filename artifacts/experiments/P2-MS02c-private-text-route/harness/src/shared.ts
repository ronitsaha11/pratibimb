/** Synthetic values. They exist in the worker, and in the content script's own check, and nowhere else. */
export const CANARIES = [
  { text: "2345 6789 0124", piiClass: "AADHAAR" },
  { text: "ABCPE1234F", piiClass: "PAN" },
  { text: "Ramesh Kumar", piiClass: "NAME" },
] as const;
export const FIELD = "@store";
