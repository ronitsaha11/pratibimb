/**
 * THE VISUAL BUILD'S PANEL PART: one button, and the picture that WOULD be shared.
 *
 * The person sees exactly the verified bytes, decoded. It is drawn on a canvas, because this extension's content
 * policy lets no page load an image from anywhere. The text here is ours. Page text has no way into it.
 *
 * THE BUTTONS FOUND are outlined and numbered HERE, on the panel's own copy. The verified bytes stay as they were. Choosing
 * one asks for one new picture and an answer: still the same button, or not. NOTHING IS CLICKED.
 */
import { VISUAL_BUILD_NAME } from "../host-lib/build-kind";
import type { Approval, Buttons, LookReport, VisualBuild } from "./contract";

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
};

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
  const choice = make("p", "visual-choice");
  choice.setAttribute("role", "status");
  const list = make("ol", "visual-buttons");
  box.append(make("legend", "visual-title", "Picture of this page"), button, status, choice, canvas, list);
  document.getElementById("consent")?.before(box);

  const busy = (on: boolean): void => {
    button.disabled = on;
    for (const b of Array.from(list.querySelectorAll("button"))) b.disabled = on;
  };
  const offer = ({ look, targets, approved }: Buttons, label: string | null): void => {
    choice.textContent =
      approved === null
        ? targets.length === 0 ? "No button was found." : `${targets.length === 1 ? "One button was" : `${targets.length} buttons were`} found. Choose one to check that it is still there.`
        : approved.ok ? `${label} is still the same button, in the same place. This build stops here: nothing was clicked.` : `Refused: ${label}. ${NOT_THE_SAME[approved.refused] ?? "It could not be checked."} Nothing was clicked.`;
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
  const run = (approve: Approval | null, label: string | null): void => {
    busy(true);
    choice.textContent = "";
    canvas.hidden = true;
    status.textContent = "Looking…";
    void (async () => {
      const report = ((await chrome.runtime.sendMessage({ kind: "VISUAL_LOOK_REQUEST", ...(approve === null ? {} : { approve }) })) ?? { looked: false, refused: "NO_ANSWER" }) as LookReport;
      // The old picture is gone, and its buttons with it.
      list.replaceChildren();
      if (!report.looked || report.verdict === "BLOCKED") choice.textContent = label === null ? "" : `Refused: ${label}. It could not be checked. Nothing was clicked.`;
      if (!report.looked) return void (status.textContent = REFUSED[report.refused] ?? `Could not take a picture (${report.refused}).`);
      if (report.verdict === "BLOCKED") return void (status.textContent = `${BLOCKED[report.reason] ?? `The check stopped it (${report.reason}).`} Nothing would be shared.`);
      const picture = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "VISUAL_PICTURE" })) as { webp: string; width: number; height: number } | null;
      if (picture === null) return void (status.textContent = "The picture is gone. Try again.");
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(picture.webp), (c) => c.charCodeAt(0))], { type: "image/webp" }));
      Object.assign(canvas, { width: bitmap.width, height: bitmap.height, hidden: false });
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      bitmap.close();
      outline(canvas, report.buttons, report.buttons.approved?.ok ? report.buttons.approved.id : null);
      offer(report.buttons, label);
      canvas.setAttribute("aria-label", `The covered page. Readable: ${report.words.join(", ")}.`);
      status.textContent = `Checked. Only ${report.words.length === 1 ? "this label is" : `these ${report.words.length} labels are`} readable: ${report.words.join(", ")}. Nothing has been sent.`;
    })()
      .catch(() => void (status.textContent = "Something went wrong. Nothing was sent."))
      .finally(() => busy(false));
  };
  button.addEventListener("click", () => run(null, null));
};
