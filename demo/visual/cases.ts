export const choice = { text: "tell nora", probabilities: { send_email: 0.48, post_message: 0.46, none: 0.06 } };
export const cards = ["mail", "message", "event", "time-off", "issue", "calculator", "venmo", "robinhood", "amazon", "pull-request"] as const;
export const profiles = [
  { name: "desktop", use: { viewport: { width: 1440, height: 1100 }, colorScheme: "light" } },
  { name: "phone", use: { viewport: { width: 320, height: 900 }, colorScheme: "dark", hasTouch: true, isMobile: true } },
] as const;
const sizes = ["card", "panel"] as const;
const modes = ["compose", "approve", "record"] as const;
const states = ["loading", "incomplete", "ambiguous", "error", "uncertain"] as const;

export type Example = {
  card: typeof cards[number];
  size: typeof sizes[number];
  mode: typeof modes[number];
  state?: typeof states[number] | "long";
};

export const examples: Example[] = [
  ...cards.flatMap((card) => sizes.flatMap((size) => modes.map((mode) => ({ card, size, mode })))),
  ...cards.flatMap((card) => sizes.map((size) => ({ card, size, mode: "compose" as const, state: "long" as const }))),
  ...states.map((state) => ({ card: "mail" as const, size: "card" as const, mode: "compose" as const, state })),
];

export const views = ["pair", "matrix", "headline", "charts", "lists", "recipe", "flow", "loop", "wide", "trip", "broad", "long", "signed", "building", "cut", "none", "unsupported"] as const;

export const nameOf = ({ card, size, mode, state }: Example) => [card, size, state ?? mode].join("-");
