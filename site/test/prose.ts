const FENCE = /^\s*(`{3,}|~{3,})/u;
const NOT_PROSE = /^\s*(?:\||<|import\b|export\b)/u;
const MARKER = /^\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+)?/u;
const INLINE_CODE = /(`+).*?\1/gu;
const LINK_TARGET = /\]\([^)]*\)/gu;
const BREAK = /(?<!\b(?:[Ee]\.[Gg]|[Ii]\.[Ee]))[.!?][)\]"'’”*_]*\s+[(["'‘“*_]*\p{Lu}/u;

export function sentenceBreaks(markdown: string): number[] {
  const lines = markdown.split("\n");
  const breaks: number[] = [];
  let frontmatter = lines[0] === "---";
  let fence: string | undefined;
  for (const [index, line] of lines.entries()) {
    if (frontmatter) {
      if (index > 0 && line === "---") frontmatter = false;
      continue;
    }
    const opener = FENCE.exec(line)?.[1];
    if (fence !== undefined) {
      if (opener?.startsWith(fence)) fence = undefined;
      continue;
    }
    if (opener !== undefined) {
      fence = opener;
      continue;
    }
    if (NOT_PROSE.test(line)) continue;
    const prose = line.replace(MARKER, "").replace(INLINE_CODE, "Code").replace(LINK_TARGET, "]");
    if (BREAK.test(prose)) breaks.push(index + 1);
  }
  return breaks;
}
