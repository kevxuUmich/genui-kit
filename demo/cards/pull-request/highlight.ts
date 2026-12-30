export type Span = { kind: "plain" | "comment" | "string" | "keyword" | "constant" | "call"; text: string };

const KNOWN = /\.[cm]?[jt]sx?$/iu;
const KEYWORDS = "as|async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|if|implements|import|in|instanceof|interface|let|new|of|return|satisfies|static|switch|throw|try|type|typeof|var|void|while|yield";
const TOKENS = new RegExp([
  String.raw`(?<comment>\/\/.*|\/\*.*?(?:\*\/|$))`,
  String.raw`(?<string>"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|${"`"}(?:[^${"`"}\\]|\\.)*${"`"})`,
  String.raw`(?<![\w$.])(?<keyword>${KEYWORDS})(?![\w$])`,
  String.raw`(?<![\w$])(?<constant>\d[\w.]*|[A-Z][A-Z\d_]{2,}|true|false|null|undefined)(?![\w$])`,
  String.raw`(?<call>[A-Za-z_$][\w$]*)(?=\()`,
].join("|"), "gu");

const kindOf = (groups: Record<string, string | undefined> = {}): Span["kind"] =>
  (["comment", "string", "keyword", "constant", "call"] as const).find((kind) => groups[kind] !== undefined) ?? "plain";

export function paint(code: string, filename: string): Span[] {
  if (!KNOWN.test(filename)) return [{ kind: "plain", text: code }];
  const spans: Span[] = [];
  let at = 0;
  for (const found of code.matchAll(TOKENS)) {
    if (found.index > at) spans.push({ kind: "plain", text: code.slice(at, found.index) });
    spans.push({ kind: kindOf(found.groups), text: found[0] });
    at = found.index + found[0].length;
  }
  return at < code.length ? [...spans, { kind: "plain", text: code.slice(at) }] : spans;
}

export function slice(spans: Span[], from: number, to: number): Span[] {
  let at = 0;
  return spans.flatMap(({ kind, text }) => {
    const part = text.slice(Math.max(0, from - at), Math.max(0, to - at));
    at += text.length;
    return part === "" ? [] : [{ kind, text: part }];
  });
}
