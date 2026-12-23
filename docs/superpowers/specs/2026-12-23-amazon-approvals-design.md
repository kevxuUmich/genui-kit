# Amazon card: approve the usual, compare a few

## Why

People mostly approve products they have bought before.
When they want something new or an alternative, they want a few options and a quick comparison.
Today the card confirms the words "pair of socks" and a quantity, with no product or price to approve.

## What the person sees

**Bought before.** The last product is already selected, so approving takes one confirm.

```
Crew socks, 6 pairs
Bought Oct 3 · $16.99, up $1.00 · Arrives Friday
Quantity [1]                         Total $16.99
Compare 2 alternatives
```

**New item, or after Compare.** At most three rows, the usual first if there is one.

```
                     Price    Rating   Arrives
( ) Clamp desk lamp  $24.99   4.4      Tomorrow   Fastest
( ) LED desk lamp    $19.99   4.2      Friday     Cheapest
( ) Wood desk lamp   $38.00   4.8      Monday     Top rated
```

- Nothing new is preselected, and Simulate order stays disabled until the person picks a product.
- An item the sample store does not carry says there is no match and cannot be confirmed.
- The sample store has socks, AA batteries, phone chargers and desk lamps. Socks and batteries were bought before.

## Approaches

1. **Products arrive as card context (picked).** Calendars and channels already reach their cards this way, and it works offline.
2. **The "which Dana?" chips.** Less code, but chips cannot line up prices, and they need a model call the offline demo does not have.

## My calls, not discussed

- The Item box shows only while comparing or when nothing is selected. Editing it clears the selected product.
- The side panel in Chat Assistant starts on the comparison, since it is the wider view.
- The selected product is always drawn, even when it is not among the options for the current item, so nobody confirms something they cannot see.
- A tag such as Cheapest appears only when one option wins outright.
- A request more specific than the usual, such as "wool socks", does not preselect the usual.
- A count of units becomes a count of packs, rounded up, so "12 AA batteries" is one 24 pack, unless the request counts packs or boxes.
- Words such as more, another, usual, same and again mean the usual, so they do not stop it being preselected.
- New, different, other and alternative mean "show me others", so the options show with the usual first and nothing is preselected.
- The comparison opens by itself when the store's answer does not list the selected product, so a pick left over from an earlier message is obvious.

## Left out

Photos, filters, sorting, subscriptions, multi-item carts and per-unit prices.
Options for one item share a pack size in the sample store, so Cheapest is true there.
An app with mixed pack sizes would need a per-unit price.
