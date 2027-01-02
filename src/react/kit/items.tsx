import { useId, type ReactElement } from "react";
import { isJsonObject, type DrawnItems, type JsonValue } from "../../core";
import { rowsOf, shown } from "../../core/drawing";
import { NOTHING } from "./facts";
import type { KitPartProps } from "./part";

type RowsProps = { items: DrawnItems; value: JsonValue | undefined; labelledBy?: string; label?: string; labelled: boolean };

function Row({ items, value, labelled }: RowsProps): ReactElement {
  if (!isJsonObject(value)) return <li className="genui-item"><span className="genui-item-main">{shown(value) || NOTHING}</span></li>;
  const entries = Object.entries(items).filter(([key]) => Object.hasOwn(value, key));
  return (
    <li className="genui-item">
      {entries.length === 0 ? NOTHING : entries.map(([key, spec], index) => {
        const item = value[key];
        if (spec.items && rowsOf(item).length) return <Rows key={key} items={spec.items} value={item} label={spec.label} labelled={labelled} />;
        const named = labelled || typeof item === "number" || typeof item === "boolean";
        return (
          <span className={index === 0 ? "genui-item-main" : "genui-detail"} key={key}>
            {named && <><span className="genui-label">{spec.label}</span> </>}
            {shown(item) || NOTHING}
          </span>
        );
      })}
    </li>
  );
}

function Rows({ items, value, label, labelledBy, labelled }: RowsProps): ReactElement {
  return (
    <>
      {labelled && label && <span className="genui-label">{label}</span>}
      <ul className="genui-items" aria-label={label} aria-labelledby={labelledBy}>
        {rowsOf(value).map((item, index) => <Row key={index} value={item} items={items} labelled={labelled} />)}
      </ul>
    </>
  );
}

function Grid({ items, value, labelledBy }: RowsProps): ReactElement {
  const keys = Object.entries(items);
  return (
    <table className="genui-table" role="table" aria-labelledby={labelledBy}>
      <thead role="rowgroup"><tr role="row">{keys.map(([key, { label }]) => <th key={key} role="columnheader" scope="col">{label}</th>)}</tr></thead>
      <tbody role="rowgroup">
        {rowsOf(value).map((item, index) => (
          <tr key={index} role="row">
            {isJsonObject(item) ? keys.map(([key, spec]) => <td key={key} role="cell" data-label={spec.label}>{shown(item[key]) || NOTHING}</td>) : <td role="cell" colSpan={keys.length}>{shown(item) || NOTHING}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const listing = (table: boolean) => function Listing({ field: { label, items = {}, stays }, value }: KitPartProps): ReactElement {
  const id = useId();
  const View = table ? Grid : Rows;
  return (
    <div className="genui-field">
      <span className="genui-label" id={id}>{label}</span>
      {rowsOf(value).length === 0 ? <span className="genui-value">{NOTHING}</span> : <View items={items} value={value} labelledBy={id} labelled={stays} />}
    </div>
  );
};

export const ItemRows = listing(false);
export const ItemTable = listing(true);
