import type { ReactElement } from "react";
import type { Pull } from "./logic";
import { blocksOf, type Block, type Inline } from "./prose";

export type Pictures = Record<string, { src: string; width: number; height: number }>;

const Text = ({ spans }: { spans: Inline[] }): ReactElement[] => spans.map(({ kind, text }, i) => {
  if (kind === "bold") return <b key={i}>{text}</b>;
  return kind === "code" ? <code key={i}>{text}</code> : <span key={i}>{text}</span>;
});

function Part({ block, pictures }: { block: Block; pictures: Pictures }): ReactElement {
  if (block.kind === "picture") {
    const picture = Object.hasOwn(pictures, block.name) ? pictures[block.name] : undefined;
    return picture ? <img {...picture} alt={block.alt} /> : <p>{block.alt || block.name}</p>;
  }
  if (block.kind === "list") {
    const items = block.items.map((spans, i) => <li key={i}><Text spans={spans} /></li>);
    return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
  }
  return block.kind === "heading" ? <h5><Text spans={block.spans} /></h5> : <p><Text spans={block.spans} /></p>;
}

export function Conversation({ pull, pictures }: { pull: Pull; pictures: Pictures }): ReactElement {
  const { author, opened, description } = pull;
  return (
    <div className="pr-box">
      <div className="pr-said">
        <span className="pr-avatar" data-portrait={author.label} aria-hidden="true" />
        <span><b>{author.login}</b> commented {opened}</span>
        <span className="pr-role">Author</span>
      </div>
      <div className="pr-prose">
        {blocksOf(description).map((block, i) => <Part key={i} block={block} pictures={pictures} />)}
        {description.trim() === "" ? <p><i>No description provided.</i></p> : null}
      </div>
    </div>
  );
}
