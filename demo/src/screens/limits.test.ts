import { checkAllowance, draftAllowance, effectsOf, type Allowance, type AllowanceDraft, type Reason } from "@kevinxu-cmd/genui-kit";
import { expect, test } from "vitest";
import config from "../genui.config";
import { usualProduct } from "../data/products";
import { people } from "../data/people";
import { eachText, grantText, limitFrom, limitName, offerText, problemIn, reasonText, usedText, valuesOf } from "./limits";

const NOW = new Date("2026-12-16T15:00:00Z");
const offerFor = (action: "buy_product" | "send_email", fields: Parameters<typeof effectsOf>[1]): AllowanceDraft => {
  const spec = config.actions[action];
  const offer = draftAllowance(spec, action, effectsOf(spec, fields));
  if (!offer) throw new Error("No limit covers this call.");
  return offer;
};
const socks = offerFor("buy_product", { product: usualProduct("socks", NOW, "UTC"), quantity: "1" });
const priya = offerFor("send_email", { to: people.filter(({ id }) => id === "priya-shah") });
const granted = (draft: AllowanceDraft): Allowance => ({ ...draft, id: "a1", grantedAt: NOW.toISOString() });
const parties = (...labels: string[]) => labels.map((label) => ({ id: label, label }));
const money: Reason = { kind: "money", money: { amount: 16.99, currency: "USD" } };

test("the reason an action stopped is one sentence that names what matters most", () => {
  const irreversible: Reason = { kind: "irreversible" };
  const social: Reason = { kind: "social", reaches: parties("Priya Shah") };
  expect(reasonText("buy_product", [money, irreversible])).toBe("Stopped because it spends $16.99.");
  expect(reasonText("send_email", [social, irreversible])).toBe("Stopped because it reaches Priya Shah.");
  expect(reasonText("send_money", [{ kind: "money", money: { amount: 35, currency: "USD" } }, social])).toBe("Stopped because it spends $35 and reaches Priya Shah.");
  expect(reasonText("create_event", [{ kind: "social", reaches: parties("A", "B", "C", "D", "E", "F") }])).toBe("Stopped because it notifies 6 guests.");
  expect(reasonText("trade_stocks", [{ kind: "always_asks" }, money, irreversible])).toBe("Stopped because you always decide this.");
  expect(reasonText("buy_product", [{ kind: "incomplete", fields: ["product", "quantity"] }])).toBe("Stopped because it needs Product and Quantity.");
  expect(reasonText("create_issue", [irreversible])).toBe("Stopped because it cannot be undone.");
  expect(reasonText("create_issue", [{ kind: "undescribed" }])).toBe("Stopped because the app has not said what it does.");
  expect(reasonText("create_event", [])).toBeNull();
});

test("a run outside a limit says which part of the limit it would break", () => {
  const over = (by: "each" | "total" | "times") => reasonText("buy_product", [{ kind: "over_limit", by, allowance: granted(socks) }, money]);
  expect(over("total")).toBe("Stopped because it would pass your $60 limit.");
  expect(over("each")).toBe("Stopped because it costs more than the $20 you allowed each time.");
  expect(over("times")).toBe("Stopped because you allowed it 10 times.");
});

test("a limit is named by the product or the person it covers", () => {
  expect([limitName(socks), offerText(socks), grantText(socks)]).toEqual(["Reorder Crew socks, 6 pairs", "Let the agent reorder these", "Let the agent reorder Crew socks, 6 pairs"]);
  expect([limitName(priya), offerText(priya)]).toEqual(["Email Priya Shah", "Let the agent email Priya Shah"]);
});

test("what a limit has used reads in money when it has a total, and in times when it does not", () => {
  expect(eachText(granted(socks))).toBe("Up to $20 each");
  expect(usedText({ allowance: granted(socks), used: { times: 2, amount: 33.98 } })).toBe("$33.98 of $60 used · 2 of 10 times · last 30 days");
  expect(eachText(granted(priya))).toBeNull();
  expect(usedText({ allowance: granted({ ...priya, days: 1 }), used: { times: 0, amount: 0 } })).toBe("0 of 10 times used · last day");
});

test("the form starts on the offer, and gives it back unchanged", () => {
  expect(valuesOf(socks)).toEqual({ each: "20", total: "60", days: "30", times: "10" });
  for (const offer of [socks, priya]) expect(limitFrom(offer, valuesOf(offer))).toEqual(offer);
});

test("the form accepts exactly the limits the server accepts", () => {
  const start = valuesOf(socks);
  const cases: [Partial<typeof start>, string | null][] = [
    [{}, null], [{ each: "12.50", total: "12.5" }, null], [{ days: "366", times: "1000" }, null],
    [{ each: "" }, "each"], [{ each: "0" }, "each"], [{ each: "-5" }, "each"], [{ each: "1e3" }, "each"], [{ each: "4.001" }, "each"],
    [{ total: "" }, "total"], [{ total: "19.99" }, "total"],
    [{ days: "0" }, "days"], [{ days: "367" }, "days"], [{ days: "1.5" }, "days"],
    [{ times: "0" }, "times"], [{ times: "1001" }, "times"], [{ times: "ten" }, "times"],
  ];
  for (const [change, field] of cases) {
    const draft = limitFrom(socks, { ...start, ...change });
    expect(problemIn(draft)?.field ?? null, JSON.stringify(change)).toBe(field);
    expect(checkAllowance(config, draft) === null, JSON.stringify(change)).toBe(field !== null);
  }
});
