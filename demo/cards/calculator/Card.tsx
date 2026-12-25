import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import type { ReactElement } from "react";
import { calculate, calculation, type CalculatorFields } from "./logic";
import "./card.css";

const keys = ["Clear", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "%", "="];
const names: Record<string, string> = { "÷": "Divide", "×": "Multiply", "−": "Subtract", "+": "Add", "=": "Equals", "%": "Percent" };

export function Card({ fields, mode, size, set }: LookAlikeProps<CalculatorFields, null>): ReactElement {
  const expression = typeof fields.expression === "string" ? fields.expression : "";
  const result = calculate(expression);
  const soFar = result ?? calculate(expression.replace(/[\s(+\-−*×/÷]+$/u, ""));
  const locked = mode === "record";
  const change = (next: string) => { set(calculation(next)); };
  const press = (key: string) => {
    if (key === "Clear") change("");
    else if (key === "=" && result !== null) change(String(result));
    else if (expression.length < 300) change(expression + key);
  };
  return (
    <div className="calc" data-size={size}>
      <div className="calc-line">
        <input aria-label="Expression" value={expression} data-long={expression.length > 20} placeholder="Enter a calculation" maxLength={300} readOnly={locked}
          onChange={(event) => { change(event.target.value); }}
          onKeyDown={(event) => { if (!locked && event.key === "Enter" && result !== null) press("="); }} />
        {!locked ? <button type="button" aria-label="Backspace" onClick={() => { change(expression.trimEnd().slice(0, -1)); }}>⌫</button> : null}
      </div>
      <output aria-label="Result" className="calc-result" data-long={String(soFar).length > 12} data-invalid={expression !== "" && soFar === null}>
        {soFar ?? (expression ? "Check the expression" : "0")}
      </output>
      {!locked ? (
        <div className="calc-keys">
          {keys.map((key) => (
            <button type="button" key={key} aria-label={names[key]} data-operation={"÷×−+=".includes(key)}
              disabled={key === "=" && result === null} onClick={() => { press(key); }}>{key}</button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
