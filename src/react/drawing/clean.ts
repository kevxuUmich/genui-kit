const GONE = "script,noscript,template,iframe,frame,object,embed,link,meta,base,audio,video,source,dialog,img,picture,button,input,select,textarea";
const LOADS = new Set(["src", "srcset", "href", "xlink:href", "action", "formaction", "ping", "background", "poster", "autofocus", "popover", "contenteditable", "tabindex"]);
const SAID = ["title", "aria-label", "aria-description", "aria-valuetext", "alt", "label"];
const STATE = /\[data-(?!(?:show|each|named)\b)[\w-]+=/iu;
const WORDS = /[\p{L}\p{N}\p{Sc}]/u;

export function clean(html: string): Document {
  const drawn = new DOMParser().parseFromString(html, "text/html");
  for (const element of drawn.querySelectorAll(GONE)) element.remove();
  for (const element of drawn.querySelectorAll("form,a")) element.replaceWith(...element.childNodes);
  for (const element of drawn.querySelectorAll("*")) {
    for (const { name, value } of [...element.attributes]) {
      if ((name.startsWith("on") || LOADS.has(name)) && !(name.endsWith("href") && value.startsWith("#"))) element.removeAttribute(name);
    }
  }
  return drawn;
}

export function wordProblems(drawn: Document): string[] {
  const written: string[] = [];
  const walk = drawn.createTreeWalker(drawn, 4);
  while (walk.nextNode()) if (walk.currentNode.parentElement?.localName !== "style") written.push(walk.currentNode.textContent ?? "");
  for (const element of drawn.querySelectorAll("*")) written.push(...SAID.map((name) => element.getAttribute(name) ?? ""));
  return [...new Set(written.map((text) => text.trim()))].filter((text) => WORDS.test(text)).map((text) => `It writes "${text}", and only the app writes words.`);
}

type Rule = CSSRule & { selectorText?: string; style?: CSSStyleDeclaration; cssRules?: CSSRuleList };
const rulesIn = (rules: Iterable<CSSRule>): Rule[] => [...rules].flatMap((rule: Rule) => [rule, ...rulesIn(rule.cssRules ?? [])]);
const rulesOf = (page: Document) => [...page.styleSheets].flatMap((sheet) => rulesIn(sheet.cssRules));

export function putStatesFirst(page: Document): void {
  for (const { selectorText = "", style } of rulesOf(page)) {
    if (style && STATE.test(selectorText)) for (const name of [...style]) style.setProperty(name, style.getPropertyValue(name), "important");
  }
}

export function styleProblems(page: Document): string[] {
  const said = rulesOf(page).map(({ style }) => style?.content ?? "").filter((content) => content !== "none" && content !== "normal" && WORDS.test(content));
  return said.length > 0 ? [`Its CSS writes ${said.join(" and ")}, and only the app writes words.`] : [];
}
