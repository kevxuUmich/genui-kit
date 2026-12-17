import { useId, type ReactElement } from "react";
import { PHRASES } from "./phrases";

export function Suggestions({ onPick }: { onPick: (text: string) => void }): ReactElement {
  const id = useId();
  return (
    <div className="try" role="group" aria-labelledby={id}>
      <span id={id}>Try</span>
      {PHRASES.map((text) => (
        <button key={text} type="button" onClick={() => { onPick(text); }}>{text}</button>
      ))}
    </div>
  );
}
