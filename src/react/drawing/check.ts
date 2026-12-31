import type { JsonValue } from "../../core";
import { lookProblems } from "./look";
import { LOCKED, openPage, type Shape } from "./page";

const WIDTHS = [250, 600];
const AWAY = "position:fixed;left:-9999px;top:0;border:0";

function problemsAt(width: number, html: string, shape: Shape, value: JsonValue | undefined): string[] {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", LOCKED);
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = `${AWAY};width:${String(width)}px;height:900px`;
  document.body.append(frame);
  try {
    const { doc, problems } = openPage(frame, html, shape, value);
    const reach = doc.createElement("style");
    reach.textContent = "*{pointer-events:auto!important}";
    doc.body.append(reach);
    frame.style.height = `${String(doc.documentElement.scrollHeight)}px`;
    return [...problems, ...lookProblems(doc, shape.piece.items, value)];
  } finally {
    frame.remove();
  }
}

export const pieceProblems = (html: string, shape: Shape, value: JsonValue | undefined): string[] =>
  [...new Set(WIDTHS.flatMap((width) => problemsAt(width, html, shape, value)))];
