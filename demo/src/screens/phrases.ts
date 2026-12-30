export const EXAMPLES = [
  { action: "send_email", tool: "Mail", text: "email nora the q3 deck" },
  { action: "post_message", tool: "Team chat", text: "tell the team standup moved to 10:30" },
  { action: "create_event", tool: "Calendar", text: "lunch with sam friday at noon" },
  { action: "request_time_off", tool: "Time off", text: "out dec 21 through jan 1" },
  { action: "create_issue", tool: "Issue tracker", text: "nora should fix the login redirect, high priority" },
  { action: "calculate", tool: "Math", text: "calculate 18% of 245" },
  { action: "send_money", tool: "Venmo", text: "venmo Alex $35 for dinner" },
  { action: "trade_stocks", tool: "Robinhood", text: "buy $100 of Apple on Robinhood" },
  { action: "buy_product", tool: "Amazon", text: "buy a pair of socks from Amazon" },
  { action: "review_pull_request", tool: "GitHub", text: "approve the rate limit PR" },
] as const;

export const VIEW_EXAMPLE = { action: null, tool: "View", text: "create a visualization for infectious diseases" } as const;

export const TENTATIVE_TEXT = "send the roadmap";

export type Example = (typeof EXAMPLES)[number];
export type Pickable = Example | typeof VIEW_EXAMPLE;

export const PHRASES = EXAMPLES.map(({ text }) => text);
