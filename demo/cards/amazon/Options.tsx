import { useId, type ReactElement } from "react";
import { dayInSentence, dayText, dollars, tagsOf, type Product, type PurchaseContext } from "./logic";

type Props = {
  item: string;
  product: Product | null;
  unreadable: string | null;
  options: Product[];
  context: PurchaseContext | null;
  pending: boolean;
  onEnter: () => void;
  onItem: (item: string) => void;
  onPick: (product: Product) => void;
};

export function Options({ item, product, unreadable, options, context, pending, onEnter, onItem, onPick }: Props): ReactElement {
  const group = useId();
  return (
    <div className="amz-comparison" onFocus={onEnter}>
      <label className="amz-item">
        Item
        <textarea rows={1} placeholder="What do you need?" value={item} maxLength={120}
          onChange={(event) => { onItem(event.target.value.replaceAll("\n", " ")); }} />
      </label>
      {unreadable === null ? null : <span className="amz-error">“{unreadable}” could not be read as a product. Choose one before ordering.</span>}
      {options.length > 0 ? (
        <fieldset className="amz-options" aria-label="Product" disabled={pending}>
          <div className="amz-columns" aria-hidden="true"><span>Price</span><span>Rating</span><span>Arrives</span></div>
          {options.map((option) => {
            const tags = tagsOf(option, options, context);
            const price = dollars(option.price);
            const rating = option.rating.toFixed(1);
            return (
              <label key={option.id} className="amz-option">
                <input type="radio" name={group} checked={option.id === product?.id} onChange={() => { onPick(option); }}
                  aria-label={[option.label, option.detail, price, `rated ${rating}`, `arrives ${dayInSentence(option.arrives, context?.today)}`, ...tags].join(", ")} />
                <span className="amz-name">
                  {option.label}
                  <span className="amz-detail amz-facts"><span>{option.detail}</span>{tags.map((tag) => <span className="amz-tag" key={tag}>{tag}</span>)}</span>
                </span>
                <span>{price}</span>
                <span>{rating}</span>
                <span>{dayText(option.arrives, context?.today)}</span>
              </label>
            );
          })}
        </fieldset>
      ) : null}
    </div>
  );
}
