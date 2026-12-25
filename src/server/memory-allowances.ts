import { canonicalJson, fits, LRU, usedOf, type Allowance, type Use } from "../core";
import type { AllowanceStore, Ctx } from "./bindings";

const PEOPLE = 1000;
const EACH = 50;
type Person = { allowances: Allowance[]; uses: Use[] };

const personId = ({ org, user }: Ctx) => canonicalJson([org, user]);

function reserve(person: Person | undefined, use: Use, now: Date): "held" | "total" | "times" | "gone" {
  const allowance = person?.allowances.find(({ id }) => id === use.allowance.id);
  if (!person || !allowance) return "gone";
  const live = person.uses.filter((past) => usedOf(past.allowance, [past], now).times > 0);
  const same = (past: Use) => past.key === use.key && past.allowance.id === allowance.id;
  if (live.some((past) => same(past) && past.amount >= use.amount)) return "held";
  const others = live.filter((past) => !same(past));
  const verdict = fits(allowance, usedOf(allowance, others, now), use.amount);
  if (verdict === "held") person.uses = [...others, { ...use, allowance }];
  return verdict;
}

export function memoryAllowances(): AllowanceStore {
  const people = new LRU<string, Person>(PEOPLE);
  const keep = (ctx: Ctx, change: (allowances: Allowance[]) => Allowance[]) => {
    const { allowances, uses } = people.get(personId(ctx)) ?? { allowances: [], uses: [] };
    const kept = change(allowances);
    people.set(personId(ctx), { allowances: kept, uses: uses.filter((use) => kept.some(({ id }) => id === use.allowance.id)) });
    return Promise.resolve();
  };
  return {
    list: (ctx) => {
      const { allowances, uses } = people.get(personId(ctx)) ?? { allowances: [], uses: [] };
      return Promise.resolve(allowances.map((allowance) => ({ allowance, used: usedOf(allowance, uses, ctx.now) })));
    },
    save: (allowance, ctx) => keep(ctx, (allowances) => [...allowances.filter(({ id }) => id !== allowance.id), allowance].slice(-EACH)),
    remove: (id, ctx) => people.get(personId(ctx)) ? keep(ctx, (allowances) => allowances.filter((allowance) => allowance.id !== id)) : Promise.resolve(),
    reserve: (use, ctx) => Promise.resolve(reserve(people.get(personId(ctx)), use, ctx.now)),
    release: (key, ctx) => {
      const person = people.get(personId(ctx));
      if (person) person.uses = person.uses.filter((use) => use.key !== key);
      return Promise.resolve();
    },
  };
}
