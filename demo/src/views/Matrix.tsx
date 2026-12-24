import type { ComparePart } from "@kevinxu-cmd/genui-kit";
import type { CSSProperties, ReactElement } from "react";
import "./matrix.css";

const ANSWER = /^(yes|no)(?=$|\s*[,(])/iu;
const MARKS = { yes: "M3.5 8.5l3 3 6-7", no: "M4.5 4.5l7 7m0-7l-7 7" };

function Cell({ text }: { text: string }): ReactElement {
  const answer = ANSWER.exec(text)?.[1]?.toLowerCase();
  if (answer !== "yes" && answer !== "no") return <>{text}</>;
  return <span className="mx-mark" data-mark={answer}><svg viewBox="0 0 16 16" aria-hidden="true"><path d={MARKS[answer]} /></svg>{text}</span>;
}

export function Matrix({ part }: { part: ComparePart }): ReactElement {
  const [corner = "", ...things] = part.columns;
  return (
    <table className="mx" aria-label={part.title} style={{ "--things": things.length } as CSSProperties}>
      <thead>
        <tr>
          {corner ? <th scope="col"><span className="sr">{corner}</span></th> : <td />}
          {things.map((thing, index) => <th key={index} scope="col">{thing}</th>)}
        </tr>
      </thead>
      <tbody>
        {part.rows.map(([fact, ...values], index) => (
          <tr key={index}>
            <th scope="row">{fact}</th>
            {values.map((value, at) => <td key={at}><Cell text={value} /></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
