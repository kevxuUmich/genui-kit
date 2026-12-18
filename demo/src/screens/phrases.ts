export const EXAMPLES = [
  { action: "send_email", tool: "Mail", text: "email dana the q3 deck" },
  { action: "post_message", tool: "Team chat", text: "tell the team standup moved to 10:30" },
  { action: "create_event", tool: "Calendar", text: "lunch with sam friday at noon" },
  { action: "request_time_off", tool: "Time off", text: "out dec 21 through jan 1" },
  { action: "create_issue", tool: "Issue tracker", text: "dana should fix the login redirect, high priority" },
] as const;

export type Example = (typeof EXAMPLES)[number];

export const PHRASES = EXAMPLES.map(({ text }) => text);
