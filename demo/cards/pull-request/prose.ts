export type Inline = { kind: "text" | "bold" | "code"; text: string };
type Shape<T> =
  | { kind: "heading" | "paragraph"; spans: T }
  | { kind: "list"; ordered: boolean; items: T[] }
  | { kind: "picture"; name: string; alt: string };
export type Block = Shape<Inline[]>;

const HEADING = /^#{1,6}\s+(.+)$/u;
const PICTURE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/u;
const ITEM = /^(?:([-*+])|\d+[.)])\s+(.+)$/u;
const MARKS = /\*\*(.+?)\*\*|`([^`]+)`/gu;

function inline(source: string): Inline[] {
  const spans: Inline[] = [];
  let at = 0;
  for (const found of source.matchAll(MARKS)) {
    if (found.index > at) spans.push({ kind: "text", text: source.slice(at, found.index) });
    spans.push(found[1] === undefined ? { kind: "code", text: found[2] ?? "" } : { kind: "bold", text: found[1] });
    at = found.index + found[0].length;
  }
  return at < source.length ? [...spans, { kind: "text", text: source.slice(at) }] : spans;
}

function blockOf(line: string): Shape<string> {
  const [, heading] = HEADING.exec(line) ?? [];
  if (heading !== undefined) return { kind: "heading", spans: heading };
  const [picture, alt = "", name = ""] = PICTURE.exec(line) ?? [];
  if (picture !== undefined) return { kind: "picture", name, alt };
  const [, bullet, item] = ITEM.exec(line) ?? [];
  return item === undefined ? { kind: "paragraph", spans: line } : { kind: "list", ordered: bullet === undefined, items: [item] };
}

function joined(last: Shape<string> | undefined, next: Shape<string>, adjacent: boolean): Shape<string> | null {
  if (last?.kind === "list" && next.kind === "list") return last.ordered === next.ordered ? { ...last, items: [...last.items, ...next.items] } : null;
  if (!adjacent || next.kind !== "paragraph") return null;
  if (last?.kind === "paragraph") return { ...last, spans: `${last.spans}\n${next.spans}` };
  return last?.kind === "list" ? { ...last, items: [...last.items.slice(0, -1), `${last.items.at(-1) ?? ""}\n${next.spans}`] } : null;
}

export function blocksOf(markdown: string): Block[] {
  const blocks: Shape<string>[] = [];
  let adjacent = false;
  for (const line of markdown.split(/\r?\n/u).map((raw) => raw.trim())) {
    if (line !== "") {
      const next = blockOf(line);
      const grown = joined(blocks.at(-1), next, adjacent);
      if (grown) blocks.pop();
      blocks.push(grown ?? next);
    }
    adjacent = line !== "";
  }
  return blocks.map((block) => {
    if (block.kind === "picture") return block;
    return block.kind === "list" ? { ...block, items: block.items.map(inline) } : { ...block, spans: inline(block.spans) };
  });
}
