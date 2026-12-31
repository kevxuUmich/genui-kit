import { useId, type ReactElement } from "react";
import { isJsonObject, type DrawnItems, type JsonObject, type JsonValue } from "../../core";
import { choicesOf, readable, rowsOf, shown } from "../../core/drawing";
import { NOTHING } from "./facts";
import type { KitPartProps } from "./part";

type Item = DrawnItems[string];
const objectOf = (item: JsonValue): JsonObject => (isJsonObject(item) ? item : {});

function wordOf(value: JsonValue | undefined, { values }: Item): string {
  const text = shown(value);
  return values?.includes(text) && choicesOf({ enum: values }).length > 0 ? readable(text) : text;
}

function Detail({ item, value }: { item: Item; value: JsonValue | undefined }): ReactElement | null {
  const text = wordOf(value, item);
  if (text === "") return null;
  return <span className="genui-detail">{typeof value === "number" || typeof value === "boolean" ? <><span className="genui-label">{item.label}</span> {text}</> : text}</span>;
}

function mainKey(items: DrawnItems, rows: JsonValue[]): string | undefined {
  const flat = Object.keys(items).filter((key) => !items[key]?.items);
  const names = (key: string) => !items[key]?.values && rows.some((row) => typeof objectOf(row)[key] === "string");
  return flat.find(names) ?? flat[0];
}

function Row({ item, items, main }: { item: JsonValue; items: DrawnItems; main: string | undefined }): ReactElement {
  const row = objectOf(item);
  if (!isJsonObject(item)) return <li className="genui-item"><span className="genui-item-main">{shown(item) || NOTHING}</span></li>;
  const keys = Object.entries(items);
  const flat = keys.filter(([, { items: inner }]) => !inner);
  const at = flat.findIndex(([key]) => key === main);
  const details = (some: typeof flat) => some.map(([key, spec]) => <Detail key={key} item={spec} value={row[key]} />);
  return (
    <li className="genui-item">
      {details(flat.slice(0, at))}
      {flat.slice(at, at + 1).map(([key, spec]) => <span key={key} className="genui-item-main">{wordOf(row[key], spec) || NOTHING}</span>)}
      <span className="genui-details">{details(flat.slice(at + 1))}</span>
      {keys.map(([key, { label, items: inner }]) => (inner && rowsOf(row[key]).length > 0 ? <Rows key={key} label={label} items={inner} value={row[key]} /> : null))}
    </li>
  );
}

function Rows({ items, value, ...named }: { items: DrawnItems; value: JsonValue | undefined; label?: string; labelledBy?: string }): ReactElement {
  const rows = rowsOf(value);
  const main = mainKey(items, rows);
  return (
    <ul className="genui-items" aria-label={named.label} aria-labelledby={named.labelledBy}>
      {rows.map((item, index) => <Row key={index} item={item} items={items} main={main} />)}
    </ul>
  );
}

function Grid({ items, value, labelledBy }: { items: DrawnItems; value: JsonValue | undefined; labelledBy: string }): ReactElement {
  const keys = Object.entries(items);
  return (
    <table className="genui-table" role="table" aria-labelledby={labelledBy}>
      <thead role="rowgroup"><tr role="row">{keys.map(([key, { label }]) => <th key={key} role="columnheader" scope="col">{label}</th>)}</tr></thead>
      <tbody role="rowgroup">
        {rowsOf(value).map((item, index) => (
          <tr key={index} role="row">
            {isJsonObject(item) ? keys.map(([key, spec]) => <td key={key} role="cell" data-label={spec.label}>{wordOf(item[key], spec) || NOTHING}</td>) : <td role="cell" colSpan={keys.length}>{shown(item) || NOTHING}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const listing = (table: boolean) => function Listing({ field: { label, items = {} }, value }: KitPartProps): ReactElement {
  const id = useId();
  const View = table ? Grid : Rows;
  return (
    <div className="genui-field">
      <span className="genui-label" id={id}>{label}</span>
      {rowsOf(value).length === 0 ? <span className="genui-value">{NOTHING}</span> : <View items={items} value={value} labelledBy={id} />}
    </div>
  );
};

export const ItemRows = listing(false);
export const ItemTable = listing(true);
