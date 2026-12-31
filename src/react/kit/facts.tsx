import { useId, type ReactElement } from "react";
import { isJsonObject } from "../../core";
import { shown } from "../../core/drawing";
import type { KitPartProps } from "./part";

export const NOTHING = "None";
const PICTURE = /^(?:data:image\/|https:\/\/)/iu;

export function Title({ value }: KitPartProps): ReactElement {
  return <p className="genui-title">{shown(value) || NOTHING}</p>;
}

export function Fact({ field, value }: KitPartProps): ReactElement {
  return (
    <p className="genui-fact">
      <span className="genui-label">{field.label}</span> <span className="genui-value">{shown(value) || NOTHING}</span>
    </p>
  );
}

export function Picture(props: KitPartProps): ReactElement {
  const { field, value } = props;
  const url = shown(value);
  return PICTURE.test(url) ? <img className="genui-picture" src={url} alt={field.label} referrerPolicy="no-referrer" /> : <Fact {...props} />;
}

export function Names({ field, value }: KitPartProps): ReactElement {
  const id = useId();
  const entries = isJsonObject(value) ? Object.entries(value) : [];
  const names = (Array.isArray(value) ? value : [value]).map(shown).filter((name) => name !== "");
  return (
    <div className="genui-field">
      <span className="genui-label" id={id}>{field.label}</span>
      {entries.length > 0 ? (
        <ul className="genui-items" aria-labelledby={id}>
          {entries.map(([key, item]) => (
            <li className="genui-item" key={key}>
              <span className="genui-item-main">{key}</span>
              <span className="genui-detail">{shown(item) || NOTHING}</span>
            </li>
          ))}
        </ul>
      ) : names.length === 0 ? <span className="genui-value">{NOTHING}</span> : (
        <ul className="genui-names" aria-labelledby={id}>
          {names.map((name, index) => <li key={index}>{name}</li>)}
        </ul>
      )}
    </div>
  );
}
