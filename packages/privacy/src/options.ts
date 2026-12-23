/**
 * WHICH OPTIONS OF A DROPDOWN A PLANNER MAY SEE (ADR-0021 §4). Pure.
 *
 * An option's text is page text. A list of states is harmless. A list of saved addresses, accounts or
 * family members is not. So every option is checked before it is offered, and one that fails is LEFT OUT:
 * not masked, not renamed. Its index is never offered, so it cannot be chosen.
 *
 * NAMES are found by exception (`screenWords`): an option holding any word that is not an ordinary one is left
 * out. So "Tamil Nadu" is offered and "Ramesh" is not. What stays open is a name that is an ordinary word.
 *
 * Returns the counts of what was withheld, never the text of it (INV-21).
 */
import { classifyText } from "./embedded.js";
import { screenWords } from "./ordinaryWords.js";
import type { LiteralOracle } from "./vaultView.js";

/** A longer list is a search box in disguise. Nothing in it is offered. */
export const MAX_OPTIONS = 300;
const MAX_OPTION_LENGTH = 80;

export interface OfferedOption {
  /** The option's index in the element. It is how a plan names it. */
  readonly index: number;
  readonly label: string;
}
export interface OptionOffer {
  readonly offered: readonly OfferedOption[];
  readonly withheld: number;
}

/** `readings` are the element's own options, in order. A disabled or empty one is not a choice. */
export function offerOptions(readings: readonly { readonly text: string; readonly disabled: boolean }[], vault: LiteralOracle, today: Date = new Date()): OptionOffer {
  if (readings.length > MAX_OPTIONS) return { offered: [], withheld: readings.length };
  const offered: OfferedOption[] = [];
  let withheld = 0;
  for (const [index, reading] of readings.entries()) {
    const label = reading.text.replace(/\s+/g, " ").trim();
    if (reading.disabled || label === "") continue;
    const rule = classifyText(label, today);
    // The demo-safe name shape fits any two capitalised words. Here the word list decides about names.
    if (label.length > MAX_OPTION_LENGTH || (rule !== "UNKNOWN" && rule !== "NAME") || screenWords(label).hidden || vault.holdsLiteral(label).held) withheld += 1;
    else offered.push({ index, label });
  }
  return { offered, withheld };
}
