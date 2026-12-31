import type { DrawnSpec, JsonObject } from "../../core";
import { lookProblems } from "./look";
import { openPage } from "./page";

const WIDTHS = [300, 640];
const MOST = 12;
const AWAY = "position:fixed;left:-9999px;top:0;border:0";
export const LOCKED = "allow-same-origin allow-scripts";

function problemsAt(width: number, html: string, spec: DrawnSpec, values: JsonObject): string[] {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", LOCKED);
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = `${AWAY};width:${String(width)}px;height:900px`;
  document.body.append(frame);
  try {
    const page = openPage(frame, html, spec, values);
    const reach = page.doc.createElement("style");
    reach.textContent = "*{pointer-events:auto!important}";
    page.doc.body.append(reach);
    const whole = page.doc.documentElement.scrollHeight;
    frame.style.height = `${String(whole)}px`;
    return [...page.problems, ...lookProblems(page, spec, values)];
  } finally {
    frame.remove();
  }
}

export function drawingProblems(html: string, spec: DrawnSpec, values: JsonObject): string[] {
  const found = new Set(WIDTHS.flatMap((width) => problemsAt(width, html, spec, values)));
  return [...found].slice(0, MOST);
}
