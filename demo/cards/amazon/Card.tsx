import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useState, type ReactElement } from "react";
import { contextFor, emptyText, factList, itemOf, optionsFor, productOf, quantityOf, totalOf, unreadableProduct, type Product, type PurchaseContext, type PurchaseFields } from "./logic";
import { Options } from "./Options";
import "./card.css";

type Props = LookAlikeProps<PurchaseFields, PurchaseContext>;

function Summary({ product, context }: { product: Product; context: PurchaseContext | null }): ReactElement {
  return (
    <div className="amz-product">
      <strong>{product.label}</strong>
      <span className="amz-detail">{product.detail}</span>
      <span className="amz-facts">{factList(product, context).map((fact) => <span key={fact}>{fact}</span>)}</span>
    </div>
  );
}

function Quantity({ fields, mode, set }: Props): ReactElement {
  const [draft, edit] = useState<string | null>(null);
  const quantity = draft ?? (typeof fields.quantity === "string" ? fields.quantity : "");
  const invalid = quantity !== "" && quantityOf(quantity) === null;
  return (
    <>
      <div className="amz-order">
        <label className="amz-quantity">
          Quantity
          <input inputMode="numeric" placeholder="0" value={quantity} readOnly={mode === "record"} aria-invalid={invalid}
            onBlur={() => { edit(null); }} onChange={(event) => {
              edit(event.target.value);
              set({ quantity: quantityOf(event.target.value) });
            }} />
        </label>
        <span>Total <strong>{totalOf(productOf(fields), fields.quantity)}</strong></span>
      </div>
      {invalid ? <span className="amz-error">Enter a whole number from 1 to 999.</span> : null}
    </>
  );
}

export function Card(props: Props): ReactElement {
  const { fields, mode, size, set } = props;
  const [opened, open] = useState(size === "panel");
  const [wasUnlisted, remember] = useState(false);
  const locked = mode === "record";
  const item = itemOf(fields);
  const product = productOf(fields);
  const unreadable = unreadableProduct(fields);
  const context = item.trim() === "" ? null : contextFor(props.context);
  const answered = context?.item === item.trim();
  const unlisted = answered ? product !== null && !context.products.some(({ id }) => id === product.id) : wasUnlisted;
  if (unlisted !== wasUnlisted) remember(unlisted);
  const comparing = !locked && (opened || unlisted || !product);
  const options = optionsFor(product, context);
  const others = options.length - 1;
  return (
    <div className="amz" data-size={size}>
      <div className="amz-head"><strong>amazon</strong><span>Simulated order</span></div>
      {comparing ? (
        <Options item={item} product={product} unreadable={unreadable} options={options} context={context} pending={context !== null && !answered}
          onEnter={() => { open(true); }}
          onItem={(next) => { set(next.trim() === item.trim() ? { item: next } : { item: next, product: null }); }}
          onPick={(picked) => {
            open(true);
            set({ product: picked });
          }} />
      ) : product ? <Summary product={product} context={context} /> : <strong className="amz-product">{unreadable ?? item}</strong>}
      <p className="amz-empty" role="status">{comparing ? emptyText(fields, context) : ""}</p>
      <Quantity {...props} />
      {size === "card" && !locked && product && others > 0 && !unlisted ? (
        <button type="button" className="amz-compare" onClick={() => { open(!opened); }}>
          {opened ? "Hide alternatives" : `Compare ${String(others)} ${others === 1 ? "alternative" : "alternatives"}`}
        </button>
      ) : null}
      <div className="amz-foot">No order will be placed</div>
    </div>
  );
}
