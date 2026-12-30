type Changed = [from: number, to: number] | null;
export type CodeLine = { kind: "same" | "added" | "removed"; before: number | null; after: number | null; code: string; changed: Changed };
export type DiffLine = { kind: "hunk" | "note"; text: string } | CodeLine;

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/u;
const SQUARES = 5;
const CHARACTERS = new Intl.Segmenter();

const charactersOf = (code: string): string[] => Array.from(CHARACTERS.segment(code), ({ segment }) => segment);

function sharedStart(a: string[], b: string[]): number {
  const most = Math.min(a.length, b.length);
  let shared = 0;
  while (shared < most && a[shared] === b[shared]) shared += 1;
  return shared;
}

function changedIn(code: string, twin: string): Changed {
  const [mine, theirs] = [charactersOf(code), charactersOf(twin)];
  const start = sharedStart(mine, theirs);
  const end = sharedStart(mine.slice(start).reverse(), theirs.slice(start).reverse());
  if (mine.length === start + end || (start + end) * 2 < Math.min(mine.length, theirs.length)) return null;
  return [mine.slice(0, start).join("").length, mine.slice(0, mine.length - end).join("").length];
}

function runFrom(lines: DiffLine[], start: number, kind: CodeLine["kind"]): CodeLine[] {
  const run: CodeLine[] = [];
  for (let line = lines[start]; line && "code" in line && line.kind === kind; line = lines[start + run.length]) run.push(line);
  return run;
}

function markChanges(lines: DiffLine[]): void {
  for (let i = 0; i < lines.length; i += 1) {
    const removed = runFrom(lines, i, "removed");
    if (removed.length === 0) continue;
    i += removed.length;
    const added = runFrom(lines, i, "added");
    if (added.length !== removed.length) continue;
    removed.forEach((line, at) => {
      const twin = added[at];
      if (!twin) return;
      line.changed = changedIn(line.code, twin.code);
      twin.changed = changedIn(twin.code, line.code);
    });
  }
}

export function linesOf(patch: string): DiffLine[] {
  let [before, after] = [0, 0];
  const lines = patch.replace(/\r?\n$/u, "").split(/\r?\n/u).map((line): DiffLine => {
    const hunk = HUNK.exec(line);
    if (hunk) {
      [before, after] = [Number(hunk[1]), Number(hunk[2])];
      return { kind: "hunk", text: line };
    }
    if (line.startsWith("\\")) return { kind: "note", text: line.slice(1).trim() };
    const code = line.slice(1);
    if (line.startsWith("+")) return { kind: "added", before: null, after: after++, code, changed: null };
    if (line.startsWith("-")) return { kind: "removed", before: before++, after: null, code, changed: null };
    return { kind: "same", before: before++, after: after++, code, changed: null };
  });
  markChanges(lines);
  return lines;
}

export function squaresOf(additions: number, deletions: number): ("added" | "removed" | "none")[] {
  const total = additions + deletions;
  const lit = Math.min(SQUARES, total);
  const added = total === 0 ? 0 : Math.round((lit * additions) / total);
  return Array.from({ length: SQUARES }, (_, i) => (i < added ? "added" : i < lit ? "removed" : "none"));
}
