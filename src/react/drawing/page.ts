import type { DrawnSpec, JsonObject, JsonValue } from "../../core";
import { idOf, shown } from "../../core/drawing";
import { clean, deadControls, styleProblems, wordProblems } from "./clean";
import { bindScope, pictureSites } from "./fill";
import { choiceOf, slotProblems } from "./slots";

export type Edit = (field: string, value: JsonValue) => void;
export type Page = { doc: Document; problems: string[]; fill: (values: JsonObject) => void; open: (tab: string) => void };

const BEFORE = "html,body{margin:0;background:#fff;color:#111;font-family:system-ui,sans-serif}*{box-sizing:border-box;min-width:0;overflow-wrap:break-word}:where([data-edit]){width:100%;padding:8px 10px;border:1px solid #8886;border-radius:6px;background:none;color:inherit;font:inherit}";
const AFTER = "*,::before,::after{transition:none!important;animation:none!important}[data-edit]{max-width:100%!important}textarea[data-edit]{resize:none!important;overflow:hidden!important}.card{width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;border:0!important;border-radius:0!important;box-shadow:none!important}:focus-visible,[data-choice]:has(input:focus-visible){outline:2px solid currentColor!important;outline-offset:2px!important}[data-panel]:not([data-open]){display:none!important}img:not([src]){display:none!important}";
const WIDEST_RADIO = 40;
const HIDDEN_RADIO = "display:block;position:absolute;opacity:0;width:1px;height:1px;margin:0";

function write(frame: HTMLIFrameElement, pictures: string): Document {
  const doc = frame.contentDocument;
  if (!doc) throw new Error("The frame has no document to draw into.");
  doc.open();
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- only a written document gets standards mode and the policy before the first paint
  doc.write(`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src ${pictures}"></head><body></body></html>`);
  doc.close();
  return doc;
}

function style(doc: Document, css: string): HTMLStyleElement {
  const element = doc.createElement("style");
  element.textContent = css;
  return element;
}

function bindEdits(root: HTMLElement, spec: DrawnSpec, edit: Edit): (values: JsonObject) => void {
  const inputs = [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[data-edit],textarea[data-edit]")];
  const grow = (input: HTMLInputElement | HTMLTextAreaElement) => {
    if (input.localName !== "textarea") return;
    input.style.height = "auto";
    input.style.height = `${String(input.scrollHeight + input.offsetHeight - input.clientHeight)}px`;
  };
  for (const input of inputs) {
    const field = input.dataset.edit ?? "";
    const { kind = "text", label = field } = spec.fields[field] ?? {};
    if (input.localName === "input") input.setAttribute("type", kind);
    if (kind === "number") input.setAttribute("step", "any");
    input.setAttribute("aria-label", label);
    input.addEventListener("input", () => {
      grow(input);
      edit(field, kind === "text" ? input.value : input.value === "" ? null : kind === "number" ? Number(input.value) : input.value);
    });
  }
  return (values) => {
    for (const input of inputs) {
      const value = shown(values[input.dataset.edit ?? ""]);
      const same = input.value === value || (input.getAttribute("type") === "number" && value !== "" && Number(input.value) === Number(value) && input.value !== "");
      if (!same) input.value = value;
      grow(input);
    }
  };
}

function bindChoices(root: HTMLElement, spec: DrawnSpec, edit: Edit): (values: JsonObject) => void {
  const radios = [...root.querySelectorAll<HTMLElement>("[data-choice]")].flatMap((label) => {
    const at = choiceOf(spec, label.dataset.choice);
    const radio = label.querySelector<HTMLInputElement>("input[type=radio]");
    const choice = at && spec.fields[at.field]?.choices?.find(({ id }) => id === at.id);
    if (!choice || !radio) return [];
    for (const element of label.querySelectorAll("[data-label]")) element.textContent = choice.label;
    for (const element of label.querySelectorAll("[data-detail]")) element.textContent = choice.detail;
    radio.name = at.field;
    radio.value = at.id;
    radio.addEventListener("change", () => { edit(at.field, at.id); });
    return [{ radio, ...at }];
  });
  return (values) => {
    for (const { radio, field, id } of radios) radio.checked = idOf(values[field] ?? null) === id;
  };
}

function bindTabs(root: HTMLElement): (tab: string) => void {
  const tabs = [...root.querySelectorAll<HTMLElement>("[data-tab]")];
  const panels = [...root.querySelectorAll<HTMLElement>("[data-panel]")];
  const open = (name: string) => {
    for (const tab of tabs) tab.setAttribute("aria-selected", String(tab.dataset.tab === name));
    for (const panel of panels) {
      panel.style.removeProperty("display");
      panel.toggleAttribute("data-open", panel.dataset.panel === name);
      const closed = panel.ownerDocument.defaultView?.getComputedStyle(panel).display === "none";
      if (closed && panel.hasAttribute("data-open")) panel.style.setProperty("display", "block", "important");
    }
  };
  for (const tab of tabs) {
    tab.setAttribute("type", "button");
    tab.setAttribute("role", "tab");
    tab.parentElement?.setAttribute("role", "tablist");
    tab.addEventListener("click", () => { open(tab.dataset.tab ?? ""); });
  }
  for (const panel of panels) {
    panel.hidden = false;
    panel.setAttribute("role", "tabpanel");
  }
  open(tabs[0]?.dataset.tab ?? "");
  return open;
}

function nameParts(root: HTMLElement, spec: DrawnSpec): void {
  for (const element of root.querySelectorAll<HTMLElement>("[data-show],[data-edit],[data-each],[data-choice]")) {
    if (element.parentElement?.closest("[data-each]")) continue;
    const field = element.dataset.each ?? element.dataset.edit ?? element.dataset.show ?? choiceOf(spec, element.dataset.choice)?.field ?? "";
    element.setAttribute("data-field", field);
    if (element.localName === "img") element.setAttribute("alt", spec.fields[field]?.label ?? "");
  }
}

export function openPage(frame: HTMLIFrameElement, html: string, spec: DrawnSpec, values: JsonObject, edit: Edit = () => undefined): Page {
  const drawn = clean(html);
  const problems = [...slotProblems(drawn.body, spec), ...wordProblems(drawn, spec), ...deadControls(drawn)];
  const doc = write(frame, pictureSites(spec, values));
  const { body } = doc;
  nameParts(drawn.body, spec);
  doc.head.append(style(doc, BEFORE));
  body.append(...[...drawn.head.childNodes, ...drawn.body.childNodes].map((node) => doc.importNode(node, true)));
  body.append(style(doc, AFTER));
  problems.push(...styleProblems(doc));
  const open = bindTabs(body);
  const fills = [bindScope(body, spec.fields), bindEdits(body, spec, edit), bindChoices(body, spec, edit)];
  for (const radio of body.querySelectorAll<HTMLElement>("[data-choice] input")) {
    if (doc.defaultView?.getComputedStyle(radio).display === "none") radio.style.cssText = HIDDEN_RADIO;
    else if (radio.offsetWidth > WIDEST_RADIO) radio.style.cssText += ";width:auto;align-self:flex-start;justify-self:start";
  }
  const fill = (next: JsonObject) => {
    for (const each of fills) each(next);
  };
  fill(values);
  return { doc, problems, fill, open };
}
