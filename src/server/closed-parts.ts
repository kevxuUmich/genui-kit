import type { GenerateChunk } from "./bindings";

const PARTS_DEPTH = 2;

function headline(rest: string): GenerateChunk | null {
  const { lead } = JSON.parse(`{${rest.replace(",", "")}`) as { lead?: string };
  return lead === undefined ? null : { lead };
}

export function closedParts(): (chunk: string) => GenerateChunk[] {
  let text = "";
  let at = 0;
  let depth = 0;
  let start = 0;
  let quoted = false;

  function closed(mark: string): GenerateChunk | null {
    if (mark === "[" || mark === "{") {
      depth += 1;
      if (depth === PARTS_DEPTH) return { title: (JSON.parse(`${text.slice(0, at)}[]}`) as { title: string }).title };
      if (depth === PARTS_DEPTH + 1) start = at;
    } else if (mark === "]" || mark === "}") {
      depth -= 1;
      if (depth === PARTS_DEPTH) return { part: JSON.parse(text.slice(start, at + 1)) as unknown };
      if (depth === PARTS_DEPTH - 1) start = at + 1;
      if (depth === 0) return headline(text.slice(start, at + 1));
    }
    return null;
  }

  return (chunk) => {
    const found: GenerateChunk[] = [];
    text += chunk;
    for (; at < text.length; at += 1) {
      const mark = text.charAt(at);
      if (quoted && mark === "\\") {
        if (at + 1 === text.length) break;
        at += 1;
      } else if (mark === '"') quoted = !quoted;
      else if (!quoted) {
        const next = closed(mark);
        if (next) found.push(next);
      }
    }
    return found;
  };
}
