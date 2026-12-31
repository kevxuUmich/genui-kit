import type { DrawnPiece, JsonValue, PieceLook } from "../../core";
import { clean, putStatesFirst, styleProblems, wordProblems } from "./clean";
import { clearText } from "./contrast";
import { fillList } from "./fill";
import { listProblems, looseProblems, own } from "./marks";

export type Shape = { piece: DrawnPiece; look: PieceLook; font: string };
export type Page = { doc: Document; problems: string[] };

export const LOCKED = "allow-same-origin";
const POLICY = "<!doctype html><html><head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'\"></head><body></body></html>";
const BEFORE = "html,body{margin:0}body{display:flow-root;font-size:15px;line-height:1.4}*{box-sizing:border-box;min-width:0;max-width:100%;overflow-wrap:break-word}";
const AFTER = "*,::before,::after{transition:none!important;animation:none!important;opacity:1!important}.own{width:auto!important;max-width:none!important;margin:0!important}[data-show]{white-space:pre-wrap!important}";

function write(frame: HTMLIFrameElement): Document {
  const doc = frame.contentDocument;
  if (!doc) throw new Error("The frame has no document to draw into.");
  doc.open();
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- only a written document gets standards mode and the policy before the first paint
  doc.write(POLICY);
  doc.close();
  return doc;
}

function style(doc: Document, css: string): HTMLStyleElement {
  const element = doc.createElement("style");
  element.textContent = css;
  return element;
}

export function openPage(frame: HTMLIFrameElement, html: string, { piece: { name, items }, look, font }: Shape, value: JsonValue | undefined): Page {
  const drawn = clean(html);
  const problems = [...listProblems(drawn.body, name, items), ...looseProblems(drawn.body), ...wordProblems(drawn)];
  const doc = write(frame);
  const { body, documentElement } = doc;
  documentElement.style.colorScheme = look.dark ? "dark" : "light";
  Object.assign(body.style, { background: look.ground, color: look.text, fontFamily: font });
  doc.head.append(style(doc, BEFORE));
  body.append(...[...drawn.head.childNodes, ...drawn.body.childNodes].map((node) => doc.importNode(node, true)), style(doc, AFTER));
  problems.push(...styleProblems(doc));
  putStatesFirst(doc);
  for (const list of own(body, "[data-each]")) fillList(list, name, items, value);
  problems.push(...clearText(body));
  return { doc, problems };
}
