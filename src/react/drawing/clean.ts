import { strangeWords, type DrawnSpec } from "../../core";
import { SLOTS } from "./slots";

const GONE = "script,noscript,template,iframe,frame,object,embed,link,meta,base,audio,video,source,dialog";
const LOADS = new Set(["src", "srcset", "href", "xlink:href", "action", "formaction", "ping", "background", "poster", "autofocus", "popover", "contenteditable", "tabindex"]);
const SAID = ["placeholder", "title", "aria-label", "aria-description", "aria-valuetext", "alt", "label", "value"];
const SLOTTED = "[data-edit],[data-tab],[data-choice],[data-choice] input";

export function clean(html: string): Document {
  const drawn = new DOMParser().parseFromString(html, "text/html");
  for (const element of drawn.querySelectorAll(GONE)) element.remove();
  for (const element of drawn.querySelectorAll("form,a")) element.replaceWith(...element.childNodes);
  for (const element of drawn.querySelectorAll("*")) {
    for (const { name, value } of [...element.attributes]) {
      const own = name.startsWith("on") || name === "data-field" || LOADS.has(name);
      if (own && !(name.endsWith("href") && value.startsWith("#"))) element.removeAttribute(name);
    }
  }
  for (const radio of drawn.querySelectorAll<HTMLInputElement>("label input[data-choice]")) {
    radio.closest("label")?.setAttribute("data-choice", radio.dataset.choice ?? "");
    radio.removeAttribute("data-choice");
  }
  for (const panel of drawn.querySelectorAll("[data-panel]")) if (!panel.querySelector(SLOTS)) panel.remove();
  const panels = new Set([...drawn.querySelectorAll<HTMLElement>("[data-panel]")].map(({ dataset }) => dataset.panel));
  for (const tab of drawn.querySelectorAll<HTMLElement>("[data-tab]")) if (!panels.has(tab.dataset.tab)) tab.remove();
  return drawn;
}

function wordsWritten(drawn: Document): string[] {
  const written: string[] = [];
  const walk = drawn.createTreeWalker(drawn, 4);
  while (walk.nextNode()) if (walk.currentNode.parentElement?.localName !== "style") written.push(walk.currentNode.textContent ?? "");
  for (const element of drawn.querySelectorAll("*")) {
    const said = SAID.filter((name) => name !== "value" || !element.closest("[data-choice]"));
    written.push(...said.map((name) => element.getAttribute(name) ?? ""));
  }
  return [...new Set(written.map((text) => text.trim().replace(/\s+/gu, " ")))].filter((text) => text !== "");
}

export function wordProblems(drawn: Document, spec: DrawnSpec): string[] {
  return wordsWritten(drawn).flatMap((text) => {
    if (/[\p{N}\p{Sc}]/u.test(text)) return [`You wrote "${text}", but only the app writes values.`];
    const strange = strangeWords(spec, text);
    return strange.length > 0 ? [`You wrote "${text}", but ${strange.map((word) => `"${word}"`).join(", ")} is not a word you may use.`] : [];
  });
}

export function deadControls(drawn: Document): string[] {
  const dead = [...drawn.querySelectorAll("button,input,select,textarea")].filter((element) => !element.matches(SLOTTED));
  return dead.length > 0 ? [`Remove every ${[...new Set(dead.map(({ localName }) => `<${localName}>`))].join(" and ")} that has no slot, because nothing would answer it.`] : [];
}

export function styleProblems(page: Document): string[] {
  const contents = (rules: Iterable<CSSRule>): string[] => [...rules].flatMap((rule) => {
    const { style, cssRules } = rule as CSSRule & { style?: CSSStyleDeclaration; cssRules?: CSSRuleList };
    return [style?.content ?? "", ...(cssRules ? contents(cssRules) : [])];
  });
  const said = [...page.styleSheets].flatMap((sheet) => contents(sheet.cssRules)).filter((content) => content !== "none" && content !== "normal" && /[\p{L}\p{N}]/u.test(content));
  return said.length > 0 ? [`CSS content may hold only symbols, not ${said.join(" or ")}.`] : [];
}
