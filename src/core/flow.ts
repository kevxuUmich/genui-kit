export type FlowLink = { from: string; answer: string; to: string; detail: string };
export type FlowBox = {
  label: string;
  detail: string;
  at: number;
  asks: boolean;
  ends: boolean;
  goes: { to: string; answer: string; how: "arrow" | "on" | "back" }[];
};
export type FlowArrow = { from: number; to: number; answer: string };
export type FlowRow = { boxes: FlowBox[]; arrows: FlowArrow[] };

type Path = FlowLink & { back: boolean };
type Places = Map<string, { row: number; at: number }>;

const MOST_ACROSS = 3;
const MIDDLE = 0.5;

function reaches(paths: Path[], from: string, goal: string): boolean {
  const found = [from];
  for (const box of found) found.push(...paths.filter((path) => !path.back && path.from === box && !found.includes(path.to)).map(({ to }) => to));
  return found.includes(goal);
}

function pathsOf(links: FlowLink[]): Path[] | null {
  const known = new Set(links.slice(0, 1).map(({ from }) => from));
  const paths: Path[] = [];
  for (const link of links) {
    const twice = paths.some(({ from, to }) => from === link.from && to === link.to);
    if (twice || !(known.has(link.from) || known.has(link.to))) return null;
    paths.push({ ...link, back: reaches(paths, link.to, link.from) });
    known.add(link.from).add(link.to);
  }
  return paths.length > 0 ? paths : null;
}

const isLedTo = (paths: Path[], label: string) => paths.some(({ to, back }) => !back && to === label);

function rowsOf(paths: Path[]): string[][] {
  const row = new Map(paths.flatMap(({ from, to }) => [[from, 0], [to, 0]]));
  for (let pass = 0; pass < paths.length; pass += 1) {
    for (const { from, to, back } of paths) if (!back) row.set(to, Math.max(row.get(to) ?? 0, (row.get(from) ?? 0) + 1));
  }
  for (const label of [...row.keys()].slice(1).filter((box) => !isLedTo(paths, box))) {
    row.set(label, Math.min(...paths.filter(({ from, back }) => !back && from === label).map(({ to }) => row.get(to) ?? 1)) - 1);
  }
  const rows: string[][] = [];
  for (const [label, index] of row) (rows[index] ??= []).push(label);
  return rows;
}

function placesOf(rows: string[][], paths: Path[]): Places {
  const places: Places = new Map();
  rows.forEach((labels, row) => {
    const pull = (label: string) => {
      const above = paths.flatMap(({ from, to, back }) => (!back && to === label && places.get(from)?.row === row - 1 ? [places.get(from)?.at ?? MIDDLE] : []));
      return above.length > 0 ? above.reduce((sum, at) => sum + at, 0) / above.length : MIDDLE;
    };
    const pulled = labels.map((label) => ({ label, at: pull(label) })).toSorted((a, b) => a.at - b.at);
    pulled.forEach(({ label, at }, index) => places.set(label, { row, at: labels.length === 1 ? at : (index + MIDDLE) / labels.length }));
  });
  return places;
}

function drawnOf(paths: Path[], places: Places): Path[] {
  const at = (label: string) => places.get(label)?.at ?? MIDDLE;
  const rowOf = (label: string) => places.get(label)?.row ?? 0;
  const touch = (a: Path, b: Path) =>
    rowOf(a.from) === rowOf(b.from) && Math.max(at(a.from), at(a.to)) >= Math.min(at(b.from), at(b.to)) && Math.max(at(b.from), at(b.to)) >= Math.min(at(a.from), at(a.to));
  const near = paths.filter(({ from, to, back }) => !back && rowOf(to) === rowOf(from) + 1);
  const first = near.filter((path, index) => near.findIndex(({ to }) => to === path.to) === index);
  const drawn: Path[] = [];
  for (const path of [...first, ...near.filter((one) => !first.includes(one))]) {
    const group = [path];
    for (const one of group) group.push(...drawn.filter((other) => !group.includes(other) && touch(one, other)));
    if (group.every(({ from }) => from === path.from) || group.every(({ to }) => to === path.to)) drawn.push(path);
  }
  return paths.filter((path) => drawn.includes(path));
}

export function flowRows(links: FlowLink[]): FlowRow[] | null {
  const paths = pathsOf(links);
  if (!paths) return null;
  const rows = rowsOf(paths);
  const places = placesOf(rows, paths);
  const drawn = drawnOf(paths, places);
  const reached = rows.flat().every((label) => !isLedTo(paths, label) || drawn.some(({ to }) => to === label));
  if (!reached || rows.some((labels) => labels.length > MOST_ACROSS)) return null;
  const at = (label: string) => places.get(label)?.at ?? MIDDLE;
  const boxOf = (label: string): FlowBox => {
    const out = paths.filter(({ from }) => from === label);
    return {
      label,
      detail: paths.find(({ to, detail, back }) => !back && to === label && detail !== "")?.detail ?? "",
      at: at(label),
      asks: out.length > 1,
      ends: out.length === 0,
      goes: out.map((path) => ({ to: path.to, answer: path.answer, how: path.back ? "back" : drawn.includes(path) ? "arrow" : "on" })),
    };
  };
  return rows.map((labels) => ({
    boxes: labels.map(boxOf).toSorted((a, b) => a.at - b.at),
    arrows: drawn.filter(({ from }) => labels.includes(from)).map(({ from, to, answer }) => ({ from: at(from), to: at(to), answer })),
  }));
}
