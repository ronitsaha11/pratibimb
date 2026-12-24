/**
 * THE VISUAL BUILD'S PANEL PART: one button, and the picture that WOULD be shared.
 *
 * The person sees exactly the verified bytes, decoded. It is drawn on a canvas, because this extension's content
 * policy lets no page load an image from anywhere. The text here is ours. Page text has no way into it.
 */
import { VISUAL_BUILD_NAME } from "../host-lib/build-kind";
import type { LookReport, VisualBuild } from "./contract";

const ABOUT = "Phase 2 development build. When you press the button, it takes one picture of this page, covers everything it cannot prove is safe, and checks the result.";
const PRIVACY = "Nothing is sent anywhere. The picture stays on this computer and is replaced by the next one.";
const REFUSED: Readonly<Record<string, string>> = {
  NO_ACTIVE_TAB_GRANT: "Click the PratiBimb toolbar button on this page first, then try again.",
  DOCUMENT_CHANGED: "This is a new page. Click the PratiBimb toolbar button on it, then try again.",
  PAGE_NOT_SUPPORTED: "This page is not supported. This build works on local test pages only.",
  ALREADY_LOOKING: "Still working on the last one.",
  PAGE_HIDDEN: "Keep the page visible, then try again.",
};
const BLOCKED: Readonly<Record<string, string>> = {
  UNMEASURABLE: "Something on this page cannot be located exactly, so all of it stays covered.",
  PAGE_CHANGED: "The page changed while the picture was taken. Try again.",
  NOTHING_LEFT: "No label could be proven safe, so all of it stays covered.",
  GEOMETRY_INEXACT: "The picture did not match the page exactly, so all of it stays covered. Try again.",
};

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
  box.append(make("legend", "visual-title", "Picture of this page"), button, status, canvas);
  document.getElementById("consent")?.before(box);

  button.addEventListener("click", () => {
    button.disabled = true;
    canvas.hidden = true;
    status.textContent = "Looking…";
    void (async () => {
      const report = ((await chrome.runtime.sendMessage({ kind: "VISUAL_LOOK_REQUEST" })) ?? { looked: false, refused: "NO_ANSWER" }) as LookReport;
      if (!report.looked) return void (status.textContent = REFUSED[report.refused] ?? `Could not take a picture (${report.refused}).`);
      if (report.verdict === "BLOCKED") return void (status.textContent = `${BLOCKED[report.reason] ?? `The check stopped it (${report.reason}).`} Nothing would be shared.`);
      const picture = (await chrome.runtime.sendMessage({ target: "offscreen", kind: "VISUAL_PICTURE" })) as { webp: string; width: number; height: number } | null;
      if (picture === null) return void (status.textContent = "The picture is gone. Try again.");
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(picture.webp), (c) => c.charCodeAt(0))], { type: "image/webp" }));
      Object.assign(canvas, { width: bitmap.width, height: bitmap.height, hidden: false });
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      bitmap.close();
      canvas.setAttribute("aria-label", `The covered page. Readable: ${report.words.join(", ")}.`);
      status.textContent = `Checked. Only ${report.words.length === 1 ? "this label is" : `these ${report.words.length} labels are`} readable: ${report.words.join(", ")}. Nothing has been sent.`;
    })()
      .catch(() => void (status.textContent = "Something went wrong. Nothing was sent."))
      .finally(() => void (button.disabled = false));
  });
};
