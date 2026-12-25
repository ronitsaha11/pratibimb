/**
 * THE VISUAL BUILD'S PANEL PART: one button, and the picture that WOULD be shared.
 *
 * The person sees exactly the verified bytes, decoded. It is drawn on a canvas, because this extension's content
 * policy lets no page load an image from anywhere. The text here is ours. Page text has no way into it.
 *
 * THE BUTTONS FOUND are outlined and numbered HERE, on the panel's own copy. The verified bytes stay as they were. Choosing
 * one asks for one new picture and an answer: still the same button, or not. Only then can the person ask for a click, and
 * says first what it should do. That press takes its own new picture, and clicks at most once.
 */
import { VISUAL_BUILD_NAME } from "../host-lib/build-kind";
import type { CardClass } from "./card";
import type { FieldOffer, NoField, Offers } from "./fill";
import type { AfterClick, Approval, Buttons, CardReport, ClickReport, Expectation, FillAsk, FromPage, LookReport, VisualBuild } from "./contract";

const ABOUT = "Phase 2 development build. When you press the button, it takes one picture of this page, covers everything it cannot prove is safe, and checks the result.";
const PRIVACY = "Nothing is sent anywhere. The picture stays on this computer and is replaced by the next one.";
const REFUSED: Readonly<Record<string, string>> = {
  NO_ACTIVE_TAB_GRANT: "Click the PratiBimb toolbar button on this page first, then try again.",
  DOCUMENT_CHANGED: "This is a new page. Click the PratiBimb toolbar button on it, then try again.",
  PAGE_NOT_SUPPORTED: "This page is not supported. This build works on local test pages only.",
  ALREADY_LOOKING: "Still working on the last one.",
  PAGE_HIDDEN: "Keep the page visible, then try again.",
  UNKNOWN_BUTTON: "That button is from an older picture. Take a new one.",
};
const BLOCKED: Readonly<Record<string, string>> = {
  UNMEASURABLE: "Something on this page cannot be located exactly, so all of it stays covered.",
  PAGE_CHANGED: "The page changed while the picture was taken. Try again.",
  NOTHING_LEFT: "No label could be proven safe, so all of it stays covered.",
  GEOMETRY_INEXACT: "The picture did not match the page exactly, so all of it stays covered. Try again.",
};

const NOT_THE_SAME: Readonly<Record<string, string>> = {
  GONE: "It is not there any more.",
  MOVED: "It has moved.",
  PAGE_CHANGED: "The page has changed since you saw it.",
  ANOTHER_ELEMENT: "Something else is in its place.",
  LOOKS_DIFFERENT: "It does not look the same any more.",
  VALUES_NOT_COMPARED: "First compare the filled fields with the card, below.",
};

const CALLED: Readonly<Record<CardClass, string>> = { NAME: "name", DOB: "date of birth", PHONE: "mobile number", AADHAAR: "Aadhaar number", PAN: "PAN" };
const called = (classes: readonly CardClass[]): string => classes.map((c) => CALLED[c]).join(", ");
function cardSaid({ kept, unsure, paymentCards, pictures }: CardReport): string {
  if (typeof pictures === "string") return `The pictures on this page could not be read (${pictures}). ${BLOCKED[pictures] ?? "Try again."} Nothing was kept.`;
  if (pictures === 0) return "There is no picture on this page to read.";
  return [
    kept.length === 0 ? "Nothing was kept." : `Kept privately in this page: ${called(kept.map((k) => k.piiClass))}. The values are not shown here and are not sent. They are forgotten when you leave this tab.`,
    unsure.length === 0 ? "" : `Seen, but not read for certain, so not kept: ${called(unsure)}.`,
    paymentCards === 0 ? "" : "A payment card number was seen. It is never kept.",
  ].filter((s) => s !== "").join(" ");
}

const NO_FIELD: Readonly<Record<NoField, string>> = {
  NO_FIELD: "no field for it was found",
  SEVERAL_FIELDS: "there are several fields for it, so please type it yourself",
  ALREADY_FILLED: "its field is not empty",
  NOT_VISIBLE: "its field cannot be seen. Scroll to it, then press “Look for fields again”",
  LOCKED: "its field cannot be changed",
  LEAVES_THE_SITE: "its form sends to another website",
};
const NOT_FILLED: Readonly<Record<string, string>> = {
  NO_CARD: "The card was forgotten. Read it again.",
  NOT_OFFERED: "That list is old. Here is a new one.",
  FIELD_CHANGED: "The field has changed since it was offered.",
  TOO_LONG_FOR_THE_FIELD: "The value does not fit into the field.",
  FIELD_DID_NOT_TAKE_IT: "The page did not accept the value.",
};

const clickSaid = (c: ClickReport): string => {
  if (c.sent === false) return `Refused: ${c.label}. ${NOT_THE_SAME[c.refused] ?? "The last check before the click failed."} Nothing was clicked.`;
  if (c.sent === "UNKNOWN") return `${c.label} may have been clicked. The page did not answer.`;
  return `Clicked ${c.label} once. ${{ CONFIRMED: "It became unavailable, as you expected.", NOT_CONFIRMED: "It did not become unavailable, so the expected result did not happen.", UNKNOWN: "Whether it worked could not be established.", LOOK_AGAIN: "To see whether it is gone, press “Show what would be shared”." }[c.result]}`;
};
const afterSaid = (a: AfterClick | null): string =>
  a === null ? "" : `${{ CONFIRMED: `${a.label} is gone, as you expected.`, NOT_CONFIRMED: `${a.label} is still there, so the expected result did not happen.`, UNKNOWN: `Whether the click on ${a.label} worked could not be established.` }[a.result]} `;

/** Outlines and numbers, over the panel's copy of the picture. */
function outline(canvas: HTMLCanvasElement, { targets, viewport }: Buttons, chosen: string | null): void {
  const g = canvas.getContext("2d")!;
  const s = canvas.width / viewport.w;
  g.font = `bold ${Math.round(15 * s)}px sans-serif`;
  g.lineWidth = 3 * s;
  for (const { id, rect } of targets) {
    g.strokeStyle = g.fillStyle = id === chosen ? "#3ddc84" : "#ffb300";
    g.strokeRect((rect.x - 5) * s, (rect.y - 5) * s, (rect.w + 10) * s, (rect.h + 10) * s);
    g.fillText(id.slice(1), (rect.x - 5) * s, (rect.y > 24 ? rect.y - 10 : rect.y + rect.h + 22) * s);
  }
}

export const visualPanel: VisualBuild["panel"] = () => {
  document.title = VISUAL_BUILD_NAME;
  const heading = document.querySelector("h1");
  if (heading) heading.textContent = VISUAL_BUILD_NAME;
  for (const [id, text] of [["about", ABOUT], ["privacy", PRIVACY]] as const) {
    const el = document.getElementById(id);
    if (el) Object.assign(el, { textContent: text, hidden: false });
  }
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, id: string, text = ""): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { id, textContent: text });
  const box = make("fieldset", "visual");
  const button = make("button", "visual-look", "Show what would be shared");
  button.type = "button";
  const status = make("p", "visual-status");
  status.setAttribute("role", "status");
  const canvas = make("canvas", "visual-picture");
  canvas.hidden = true;
  canvas.style.width = "100%";
  canvas.setAttribute("role", "img");
  const card = make("button", "visual-card", "Read a card on this page");
  card.type = "button";
  const kept = make("p", "visual-kept");
  kept.setAttribute("role", "status");
  const forget = make("button", "visual-forget", "Forget the card");
  forget.type = "button";
  forget.hidden = true;
  const fill = make("div", "visual-fill");
  const choice = make("p", "visual-choice");
  choice.setAttribute("role", "status");
  const list = make("ol", "visual-buttons");
  const act = make("div", "visual-act");
  box.append(make("legend", "visual-title", "Picture of this page"), button, " ", card, status, kept, forget, fill, choice, act, canvas, list);
  document.getElementById("consent")?.before(box);

  const busy = (on: boolean): void => {
    button.disabled = card.disabled = forget.disabled = on;
    for (const b of Array.from(box.querySelectorAll<HTMLButtonElement | HTMLSelectElement>("li button, #visual-act button, #visual-act select, #visual-fill button"))) b.disabled = on;
  };
  /** After "still the same": what should it do, and then one press for one click. */
  const offerClick = (look: string, id: string, label: string, drawn: boolean): void => {
    const should = make("select", "visual-expect");
    const options: readonly (readonly [Expectation, string])[] = [...(drawn ? [] : [["UNAVAILABLE", "It becomes unavailable (greyed out)"] as const]), ["GONE", "It goes away"]];
    should.append(...options.map(([value, text]) => Object.assign(document.createElement("option"), { value, textContent: text })));
    const ask = make("label", "visual-expect-label", "What should clicking it do? ");
    ask.append(should);
    const once = make("button", "visual-click", `Click ${label} once`);
    once.type = "button";
    once.addEventListener("click", () => run({ look, id, click: should.value as Expectation }, label));
    act.replaceChildren(ask, once);
  };
  const offer = ({ look, targets, approved, clicked }: Buttons, after: AfterClick | null, label: string | null): void => {
    if (approved?.ok && clicked === null) offerClick(look, approved.id, label ?? "", targets.some((t) => t.id === approved.id && t.source === "drawn"));
    choice.textContent = afterSaid(after) + (
      clicked !== null ? clickSaid(clicked)
      : approved === null
        ? targets.length === 0 ? "No button was found." : `${targets.length === 1 ? "One button was" : `${targets.length} buttons were`} found. Choose one to check that it is still there.`
        : approved.ok ? `${label} is still the same button, in the same place. Nothing was clicked yet.` : `Refused: ${label}. ${NOT_THE_SAME[approved.refused] ?? "It could not be checked."} Nothing was clicked.`);
    list.replaceChildren(
      ...targets.map((t) => {
        const item = document.createElement("li");
        // The number in the picture. Some words are no buttons, so the numbers may have gaps.
        item.value = Number(t.id.slice(1));
        const b = Object.assign(document.createElement("button"), { type: "button", textContent: t.source === "drawn" ? `${t.label} (drawn in a picture)` : t.label });
        b.dataset["target"] = t.id;
        b.addEventListener("click", () => run({ look, id: t.id }, t.label));
        item.append(b);
        return item;
      })
    );
  };
  /**
   * ONE QUESTION AT A TIME. An answer that was asked for before a card was read must not be shown after it: the panel would say
   * "forgotten" of a card that is kept. So each waits for the one before, and none is ever out of date.
   */
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = (work: () => Promise<void>): void => {
    queue = queue.then(work, work);
  };

  /** One line for each field: fill it, then say whether it matches. The page tells only which kinds of value fit. */
  const askFill = async (ask: FillAsk): Promise<void> => {
    busy(true);
    const got = (await chrome.runtime.sendMessage({ kind: "VISUAL_FILL_REQUEST", ask }).catch(() => undefined)) as FromPage | undefined;
    busy(false);
    if (got?.ok !== true || got.step !== "FILL") return void fill.replaceChildren(make("p", "visual-fill-said", "The page did not answer. Nothing was filled."));
    const { outcome, offers } = got;
    showFields(offers, outcome === null ? "" : outcome.ok ? `Filled: ${CALLED[outcome.filled.piiClass]}. Nothing was submitted.` : `Not filled. ${NOT_FILLED[outcome.refused] ?? (outcome.refused in NO_FIELD ? `For now, ${NO_FIELD[outcome.refused as NoField]}.` : `It was refused (${outcome.refused}).`)}`);
  };
  const showFields = (offers: Offers, said: string): void => {
    const press = (text: string, ask: FillAsk, name: string): HTMLButtonElement => {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: text });
      b.dataset["fill"] = name;
      b.addEventListener("click", () => {
        busy(true);
        inTurn(() => askFill(ask));
      });
      return b;
    };
    const line = (...parts: (string | Node)[]): HTMLElement => {
      const p = document.createElement("p");
      p.append(...parts);
      return p;
    };
    const compare = ({ id, piiClass }: FieldOffer): HTMLElement => line(`Compare the ${CALLED[piiClass]} in the form with the card. Is every character right? `, press("Yes, it matches", { op: "COMPARED", id, matches: true }, `yes-${piiClass}`), " ", press("No, clear it", { op: "COMPARED", id, matches: false }, `no-${piiClass}`));
    const none = Object.entries(offers.not) as [CardClass, NoField][];
    fill.replaceChildren(
      make("p", "visual-fill-said", said),
      ...offers.unchecked.map(compare),
      ...offers.fields.map(({ id, piiClass }) => line(press(`Fill the ${CALLED[piiClass]}`, { op: "FILL", offer: offers.offer, id }, `fill-${piiClass}`))),
      ...(none.length === 0 ? [] : [line(`Not offered: ${none.map(([c, why]) => `${CALLED[c]} (${NO_FIELD[why]})`).join("; ")}.`)]),
      ...(forget.hidden ? [] : [line(press("Look for fields again", { op: "OFFER" }, "again"))])
    );
  };

  /** What the page still keeps, in the tab that is in front now. */
  const stillKept = async (ask: boolean): Promise<void> => {
    const got = (await chrome.runtime.sendMessage({ kind: "VISUAL_CARD_REQUEST", forget: ask }).catch(() => undefined)) as { ok?: boolean; kept?: CardReport["kept"] } | undefined;
    if (got?.ok === true && (got.kept?.length ?? 0) > 0) return;
    if (!forget.hidden) {
      kept.textContent = "The card was forgotten.";
      forget.hidden = true;
    }
  };
  /** The lines as the page in front has them now. What was filled still waits to be compared, also after the card is gone. */
  const refreshFields = async (): Promise<void> => {
    const got = (await chrome.runtime.sendMessage({ kind: "VISUAL_FILL_REQUEST", ask: { op: "OFFER" } }).catch(() => undefined)) as FromPage | undefined;
    if (got?.ok === true && got.step === "FILL") showFields(got.offers, "");
    else fill.replaceChildren();
  };
  forget.addEventListener("click", () => {
    busy(true);
    inTurn(() => stillKept(true).then(refreshFields).finally(() => busy(false)));
  });
  chrome.tabs?.onActivated?.addListener(() => inTurn(() => stillKept(false).then(refreshFields)));
  chrome.tabs?.onUpdated?.addListener((_id, change) => {
    if (change.status === "complete") inTurn(() => stillKept(false).then(refreshFields));
  });

  const run = (approve: Approval | null, label: string | null, read = false): void => {
    busy(true);
    choice.textContent = "";
    canvas.hidden = true;
    status.textContent = "Looking…";
    inTurn(() => (async () => {
      const report = ((await chrome.runtime.sendMessage({ kind: "VISUAL_LOOK_REQUEST", ...(approve === null ? {} : { approve }), ...(read ? { read } : {}) })) ?? { looked: false, refused: "NO_ANSWER" }) as LookReport;
      // The old picture is gone, and its buttons with it.
      list.replaceChildren();
      act.replaceChildren();
      if (!report.looked || report.verdict === "BLOCKED") choice.textContent = (report.looked ? afterSaid(report.after) : "") + (label === null ? "" : `Refused: ${label}. It could not be checked. Nothing was clicked.`);
      if (report.looked && report.verdict !== "READ") await refreshFields().then(() => busy(true));
      if (report.looked && report.verdict === "READ") {
        kept.textContent = cardSaid(report.card);
        forget.hidden = report.card.kept.length === 0;
        await refreshFields();
        busy(true);
        return void (status.textContent = "One picture was read and thrown away. Nothing has been sent.");
      }
      if (report.looked && report.verdict === "ACTED") {
        choice.textContent = afterSaid(report.after) + clickSaid(report.clicked);
        return void (status.textContent = "One new picture was compared with the last one and thrown away. Nothing has been sent.");
      }
      if (!report.looked) return void (status.textContent = REFUSED[report.refused] ?? `Could not take a picture (${report.refused}).`);
      if (report.verdict === "BLOCKED") return void (status.textContent = `${BLOCKED[report.reason] ?? `The check stopped it (${report.reason}).`} Nothing would be shared.`);
      const picture = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "VISUAL_PICTURE" })) as { webp: string; width: number; height: number } | null;
      if (picture === null) return void (status.textContent = "The picture is gone. Try again.");
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(picture.webp), (c) => c.charCodeAt(0))], { type: "image/webp" }));
      Object.assign(canvas, { width: bitmap.width, height: bitmap.height, hidden: false });
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      bitmap.close();
      outline(canvas, report.buttons, report.buttons.approved?.ok ? report.buttons.approved.id : null);
      offer(report.buttons, report.after, label);
      canvas.setAttribute("aria-label", `The covered page. Readable: ${report.words.join(", ")}.`);
      status.textContent = `Checked. Only ${report.words.length === 1 ? "this label is" : `these ${report.words.length} labels are`} readable: ${report.words.join(", ")}. Nothing has been sent.`;
    })()
      .catch(() => void (status.textContent = "Something went wrong. Nothing was sent."))
      .finally(() => busy(false)));
  };
  button.addEventListener("click", () => run(null, null));
  card.addEventListener("click", () => run(null, null, true));
};
