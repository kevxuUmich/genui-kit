import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useState, type ReactElement } from "react";
import { estimate, quantityOf, stocks, type TradeFields } from "./logic";
import "./card.css";

type Props = LookAlikeProps<TradeFields, null>;

function Quantity({ fields, set, mode }: Props): ReactElement {
  const [draft, edit] = useState<string | null>(null);
  const quantity = draft ?? (typeof fields.quantity === "string" ? fields.quantity : "");
  const unit = fields.unit === "shares" ? "shares" : "dollars";
  const invalid = quantity !== "" && !quantityOf(quantity, unit);
  return (
    <>
      <label className="rh-row">
        {unit === "shares" ? "Shares" : "Amount ($)"}
        <input inputMode="decimal" value={quantity} data-long={quantity.length >= 10} placeholder="0" readOnly={mode === "record"} aria-invalid={invalid}
          onBlur={() => { edit(null); }} onChange={(event) => {
            edit(event.target.value);
            set({ quantity: quantityOf(event.target.value, unit) });
          }} />
      </label>
      {invalid ? <span role="alert">Enter a positive number with up to {unit === "shares" ? 6 : 2} decimal places.</span> : null}
    </>
  );
}

export function Card(props: Props): ReactElement {
  const { fields, mode, size, set } = props;
  const locked = mode === "record";
  const stock = stocks.find(({ symbol }) => symbol === fields.symbol);
  const shares = fields.unit === "shares";
  return (
    <div className="rh" data-size={size}>
      <div className="rh-head"><strong>Robinhood</strong><span>Simulated order</span></div>
      <div className="rh-side" role="group" aria-label="Order side">
        {["Buy", "Sell"].map((side) => (
          <button type="button" key={side} aria-pressed={fields.side === side} disabled={locked} onClick={() => { set({ side }); }}>{side}</button>
        ))}
      </div>
      <label className="rh-row">
        Stock
        <select value={stock?.symbol ?? ""} disabled={locked} onChange={(event) => { set({ symbol: event.target.value }); }}>
          <option value="" disabled>Choose a stock</option>
          {stocks.map(({ symbol, name }) => <option value={symbol} key={symbol}>{symbol} · {name}</option>)}
        </select>
      </label>
      <div className="rh-row">Sample price<strong>{stock ? `$${stock.price.toFixed(2)}` : "-"}</strong></div>
      <label className="rh-row">
        Order in
        <select value={shares ? "shares" : "dollars"} disabled={locked}
          onChange={(event) => { set({ unit: event.target.value, quantity: null }); }}>
          <option value="dollars">Dollars</option><option value="shares">Shares</option>
        </select>
      </label>
      <Quantity {...props} key={shares ? "shares" : "dollars"} />
      <div className="rh-row rh-total">
        {shares ? (fields.side === "Sell" ? "Estimated credit" : "Estimated cost") : "Estimated shares"}
        <output>{estimate(fields) || "-"}</output>
      </div>
    </div>
  );
}
