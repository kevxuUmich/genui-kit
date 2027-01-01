import { useId, type ReactElement } from "react";
import type { DrawnField } from "../../core";
import { choiceId, shown } from "../../core/drawing";
import type { KitPartProps } from "./part";

const WRITTEN: Partial<Record<DrawnField["kind"], RegExp>> = {
  number: /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/iu,
  date: /^\d{4}-\d{2}-\d{2}$/u,
  time: /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/u,
};

export function Writing({ field, value, onChange }: KitPartProps): ReactElement {
  const text = shown(value);
  return (
    <label className="genui-field">
      <span className="genui-label">{field.label}</span>
      <span className="genui-grow" data-text={text}>
        <textarea className="genui-input" rows={1} value={text} onChange={(event) => { onChange(event.target.value); }} />
      </span>
    </label>
  );
}

export function Box({ field: { kind, label }, value, onChange }: KitPartProps): ReactElement {
  const text = shown(value);
  const valid = WRITTEN[kind]?.test(text) && (kind !== "date" || (!text.startsWith("0000") && new Date(text).toJSON() === `${text}T00:00:00.000Z`));
  const type = text === "" || valid ? kind : "text";
  const changed = (next: string) => { onChange(next === "" ? null : type === "number" ? Number(next) : next); };
  return (
    <label className="genui-field">
      <span className="genui-label">{label}</span>
      <input className="genui-input" type={type} step={type === "number" ? "any" : undefined} value={text} onChange={(event) => { changed(event.target.value); }} />
    </label>
  );
}

export function Options({ field: { label, choices = [] }, value, onChange }: KitPartProps): ReactElement {
  const id = useId();
  const chosen = value === undefined ? null : choiceId(value);
  const unlisted = chosen === null || choices.some((choice) => choice.id === chosen) ? [] : [{ id: chosen, label: shown(value) || "Null", detail: "" }];
  const options = [...choices, ...unlisted];
  return (
    <div className="genui-field" role="radiogroup" aria-labelledby={id}>
      <span className="genui-label" id={id}>{label}</span>
      <div className="genui-options" data-count={options.length % 2 === 0 ? "even" : "odd"}>
        {options.map((option) => (
          <label key={option.id} className="genui-option">
            <input type="radio" name={id} checked={option.id === chosen} onChange={() => { onChange(option.id); }} />
            <span className="genui-option-text">
              <span className="genui-option-label">{option.label}</span>
              {option.detail === "" ? null : <span className="genui-option-detail">{option.detail}</span>}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
