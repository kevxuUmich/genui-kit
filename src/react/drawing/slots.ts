import type { DrawnField, DrawnSpec } from "../../core";

type Names = Record<string, Pick<DrawnField, "label" | "items"> & Partial<DrawnField> & { values?: string[] | undefined }>;
export const SLOTS = "[data-show],[data-edit],[data-choice],[data-each]";
const EDITED = new Set(["text", "number", "date", "time"]);

export const outer = (root: Element, selector: string): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => {
    const list = element.parentElement?.closest("[data-each]");
    return !list || list === root || !root.contains(list);
  });

export const choiceOf = (spec: DrawnSpec, slot = ""): { field: string; id: string } | null => {
  for (const [field, { choices = [] }] of Object.entries(spec.fields)) {
    const choice = choices.find(({ id }) => `${field}:${id}` === slot);
    if (choice) return { field, id: choice.id };
  }
  return null;
};

function listProblems(list: HTMLElement, names: Names, at: string): { key: string; problems: string[] } {
  const key = list.dataset.each ?? "";
  const field = Object.hasOwn(names, key) ? names[key] : undefined;
  if (!field || (field.kind !== undefined && field.kind !== "list")) return { key, problems: [`data-each="${key}": there is no list called that${at}.`] };
  const inside: Names = field.items ?? { ".": { label: "" } };
  const { used, problems } = scopeProblems(list, inside, ` in ${key}`);
  const left = Object.entries(inside).filter(([name, item]) => !used.has(name) && !item.values).map(([name]) => `data-show="${name}"`);
  return { key, problems: [...problems, ...(left.length > 0 ? [`${key}: every item also needs ${left.join(", ")}.`] : [])] };
}

function scopeProblems(root: Element, names: Names, at: string): { used: Set<string>; problems: string[] } {
  const used = new Set<string>();
  const problems: string[] = [];
  const shows = outer(root, "[data-show]");
  if (root.matches("[data-each][data-show]")) shows.push(root as HTMLElement);
  for (const element of shows) {
    if (element.matches("[data-each]") && element !== root) continue;
    const key = element.dataset.show ?? "";
    const field = Object.hasOwn(names, key) ? names[key] : undefined;
    if (!field) problems.push(`data-show="${key}": there is nothing called that${at}. Use ${Object.keys(names).join(", ")}.`);
    else if (field.items) problems.push(`${key}: it is a list${at}, so use data-each="${key}".`);
    else if (field.kind === "image" && element.localName !== "img") problems.push(`${key}: it is a picture, so use <img data-show="${key}">.`);
    used.add(key);
  }
  for (const list of outer(root, "[data-each]")) {
    const inner = listProblems(list, names, at);
    used.add(inner.key);
    problems.push(...inner.problems);
  }
  return { used, problems };
}

function choiceProblems(root: Element, spec: DrawnSpec): string[] {
  const labels = [...root.querySelectorAll<HTMLElement>("[data-choice]")];
  const unknown = labels.filter((label) => !choiceOf(spec, label.dataset.choice)).map((label) => `data-choice="${label.dataset.choice ?? ""}": there is no such choice.`);
  const missing = Object.entries(spec.fields).flatMap(([field, { choices = [] }]) =>
    choices.flatMap(({ id, detail }) => {
      const label = labels.find((element) => element.dataset.choice === `${field}:${id}`);
      const whole = label?.localName === "label" && label.querySelector("input[type=radio]") && label.querySelector("[data-label]") && (detail === "" || label.querySelector("[data-detail]"));
      return whole ? [] : [`${field}: it needs a <label data-choice="${field}:${id}"> with an <input type="radio">, an empty data-label${detail === "" ? "" : " and an empty data-detail"} inside.`];
    }));
  return [...unknown, ...missing];
}

function editProblems(root: Element, spec: DrawnSpec): string[] {
  const edits = [...root.querySelectorAll<HTMLElement>("[data-edit]")];
  const wrong = edits.filter(({ dataset, localName }) => !EDITED.has(spec.fields[dataset.edit ?? ""]?.kind ?? "") || !["input", "textarea"].includes(localName));
  return wrong.map(({ dataset: { edit = "" } }) => {
    const kind = spec.fields[edit]?.kind;
    return kind !== undefined && EDITED.has(kind) ? `${edit}: data-edit goes on an <input> or a <textarea>.` : `${edit}: the person cannot change it, so show it as text with data-show="${edit}".`;
  });
}

function tabProblems(root: Element, spec: DrawnSpec): string[] {
  const panels = [...root.querySelectorAll<HTMLElement>("[data-panel]")];
  const tabs = new Set([...root.querySelectorAll<HTMLElement>("[data-tab]")].map(({ dataset }) => dataset.tab));
  const shut = new Set(panels.map(({ dataset }) => dataset.panel ?? "").filter((name) => !tabs.has(name)));
  const slot = ({ dataset }: HTMLElement) => dataset.each ?? dataset.edit ?? dataset.show ?? choiceOf(spec, dataset.choice)?.field ?? "";
  const slots = [...root.querySelectorAll<HTMLElement>(SLOTS)].filter((element) => !element.parentElement?.closest("[data-each]"));
  const inView = new Set(slots.filter((element) => !element.closest("[data-panel]")).map(slot));
  const hidden = new Set(slots.map(slot).filter((field) => spec.fields[field]?.stays && !inView.has(field)));
  return [
    ...Array.from(shut, (name) => `data-panel="${name}": nothing opens it, so add a <button data-tab="${name}">.`),
    ...Array.from(hidden, (field) => `${field}: keep it in view, outside every data-panel.`),
  ];
}

export function slotProblems(root: Element, spec: DrawnSpec): string[] {
  const { used, problems } = scopeProblems(root, spec.fields, "");
  for (const { dataset } of root.querySelectorAll<HTMLElement>("[data-edit]")) used.add(dataset.edit ?? "");
  const lost = Object.entries(spec.fields).filter(([field, { kind }]) => kind !== "choice" && !used.has(field));
  const slot = ({ kind, items }: DrawnField) => (items ? "each" : EDITED.has(kind) ? "edit" : "show");
  return [...lost.map(([field, spec]) => `${field}: it is not on the card, so add data-${slot(spec)}="${field}".`), ...problems, ...editProblems(root, spec), ...choiceProblems(root, spec), ...tabProblems(root, spec)];
}
