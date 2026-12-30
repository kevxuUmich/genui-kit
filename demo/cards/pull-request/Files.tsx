import { useId, useState, type CSSProperties, type ReactElement } from "react";
import { linesOf, squaresOf, type CodeLine } from "./diff";
import { paint, slice, type Span } from "./highlight";
import { Icon } from "./icons";
import type { PullFile } from "./logic";
import "./diff.css";

const SIGNS = { same: " ", added: "+", removed: "−" };

function Counts({ additions, deletions }: Pick<PullFile, "additions" | "deletions">): ReactElement {
  return (
    <span className="pr-count">
      {additions > 0 ? <span data-kind="added">+{additions}</span> : null}
      {deletions > 0 ? <span data-kind="removed">−{deletions}</span> : null}
      <span className="pr-squares" aria-hidden="true">{squaresOf(additions, deletions).map((kind, i) => <i key={i} data-kind={kind} />)}</span>
    </span>
  );
}

const Colored = ({ spans }: { spans: Span[] }): ReactElement[] => spans.map(({ kind, text }, i) => <span key={i} data-code={kind}>{text}</span>);

function Line({ line, filename }: { line: CodeLine; filename: string }): ReactElement {
  const { kind, before, after, code, changed } = line;
  const spans = paint(code, filename);
  const [from, to] = changed ?? [code.length, code.length];
  const indent = { "--pr-indent": `${String(code.search(/\S|$/u) + 2)}ch` } as CSSProperties;
  return (
    <div className="pr-line" data-kind={kind}>
      <span className="pr-num" aria-hidden="true">{before}</span>
      <span className="pr-num" aria-hidden="true">{after}</span>
      <span className="pr-sign">{SIGNS[kind]}</span>
      <code style={indent}>
        <Colored spans={slice(spans, 0, from)} />
        {to > from ? <mark><Colored spans={slice(spans, from, to)} /></mark> : null}
        <Colored spans={slice(spans, to, code.length)} />
      </code>
    </div>
  );
}

function Diff({ filename, patch }: Pick<PullFile, "filename" | "patch">): ReactElement {
  if (patch === null) return <p className="pr-none">No preview for this file.</p>;
  return (
    <div className="pr-diff">
      {linesOf(patch).map((line, i) => ("code" in line ? <Line key={i} line={line} filename={filename} /> : <div key={i} className="pr-hunk">{line.text}</div>))}
    </div>
  );
}

function File({ file, first, fixed }: { file: PullFile; first: boolean; fixed: boolean }): ReactElement {
  const [opened, open] = useState(first);
  const id = useId();
  const shown = fixed || opened;
  const label = <><span className="pr-path">{file.filename}</span><Counts {...file} /></>;
  return (
    <div className="pr-box">
      {fixed ? <div className="pr-file">{label}</div> : (
        <button type="button" className="pr-file" aria-expanded={shown} aria-controls={id} onClick={() => { open(!opened); }}><Icon name="down" />{label}</button>
      )}
      <div id={id} hidden={!shown}>{shown ? <Diff {...file} /> : null}</div>
    </div>
  );
}

export function Files({ files, fixed }: { files: PullFile[]; fixed: boolean }): ReactElement {
  const total = (side: "additions" | "deletions") => files.reduce((sum, file) => sum + file[side], 0);
  return (
    <div className="pr-files">
      <div className="pr-sum">
        <Icon name="diff" /><span><b>{files.length} {files.length === 1 ? "file" : "files"}</b> changed</span>
        <Counts additions={total("additions")} deletions={total("deletions")} />
      </div>
      {files.map((file, i) => <File key={file.filename} file={file} first={i === 0} fixed={fixed} />)}
    </div>
  );
}
