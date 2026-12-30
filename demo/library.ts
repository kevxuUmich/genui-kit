import { cards, examples } from "./visual/cases.ts";

export const groups = {
  foundations: "Foundations",
  primitives: "Primitives",
  components: "Components",
  "look-alikes": "Look-alikes",
  screens: "Screens",
};

export type Group = keyof typeof groups;
export type Entry = {
  id: string;
  title: string;
  group: Group;
  purpose: string;
  source: string;
  symbol: string;
  selector: string;
  states: string[];
  uses: string[];
  styles: string[];
};

const home = "agent-home";
const chat = "chat-assistant";
const both = [home, chat];
const screen = (file: string) => `src/screens/${file}.tsx`;
const foundation = (id: string, title: string, purpose: string): Entry => ({
  group: "foundations", id, title, purpose, source: "src/tokens.css", symbol: "", selector: ".specimens", states: [], uses: both, styles: [],
});

function part(group: Group, id: string, title: string, purpose: string, source: string, symbol: string, selector: string,
  styles: string[], states: string[] = [], uses = both): Entry {
  return { group, id, title, purpose, source, symbol, selector, styles, states, uses };
}

const foundations = [
  foundation("typography", "Typography", "Diatype sets the reading text. Diatype Mono keeps tool names, values and code easy to compare."),
  foundation("colors", "Colors", "Surface, text and action colors respond to the color scheme. Switch themes to compare the same tokens."),
  foundation("rounding", "Rounding", "Small corners group fields. Larger radii frame cards and separate actions from the content around them."),
  foundation("elevation", "Elevation", "Borders separate adjacent surfaces. Shadows lift cards, floating controls and dialogs above them."),
  foundation("motion", "Motion", "Short transitions show where a new suggestion or record enters the conversation."),
];

const primitives = [
  part("primitives", "icons", "Icons", "A common set of line icons labels navigation, settings and utility actions.", screen("Symbol"), "SymbolIcon", ".i", ["page"]),
  part("primitives", "action-icons", "Action icons", "Each action keeps its symbol and color from the first suggestion through review.", screen("ActionIcon"), "ActionIcon", "[data-tool]", ["tokens"]),
  part("primitives", "agent-mark", "Agent mark", "Pip blinks and looks around while visible. Reduced motion keeps the face still.", screen("AgentMark"), "AgentMark", ".agent-mark", ["details", "sidebar"]),
  part("primitives", "buttons", "Buttons", "Use a solid button for confirmation, an outline for an alternative and a quiet button for dismissal.", "src/screens/frame-actions.css", "", ".btn", ["screens/frame-actions", "sidebar"], ["enabled", "disabled"]),
  part("primitives", "pills", "Pills", "A suggestion offers one action to accept or two interpretations to choose between.", screen("Composer"), "Pills", ".pill", ["screens/composer"], ["ghost", "choose"]),
  part("primitives", "chips", "Chips", "Chips resolve a field when a name points to several people. Choose a candidate to see the draft update.", screen("CardFrame"), "CardFrame", ".frame-chip", ["screens/card-frame"]),
  part("primitives", "avatars", "Avatars", "The same local portrait follows the demo account from the sidebar to its messages and calendar events.", screen("Settings"), "Avatar", ".avatar", ["sidebar"], ["guest", "profile"]),
];

const components = [
  part("components", "composer", "Composer", "Type a request, choose an example or accept a suggestion with Tab. Enter opens the draft for review, or runs it at once when it is private and can be undone.", screen("Composer"), "ComposerBox", ".composer", ["screens/composer"], ["input", "ghost", "choose", "committed", "open"]),
  part("components", "suggestions", "Suggestions", "Browse example prompts or search by action, tool or phrase. Picking an example fills the composer.", screen("Suggestions"), "Suggestions", ".examples, .brand .icon-btn", ["sidebar"], ["examples", "search"]),
  part("components", "decision-line", "Decision line", "Compare the top two matches alongside the suggestion. Open the info icon on a draft to see the source and timing of each step.", screen("DecisionLine"), "DecisionLine", ".gk-line, .gk-info", ["screens/composer", "screens/decision"], ["ghost", "choose", "committed", "open"]),
  part("components", "card-frame", "Card frame", "The frame names the action and account, asks for missing information and holds the confirmation controls.", screen("CardFrame"), "CardFrame", ".frame", ["screens/card-frame", "screens/frame-actions"]),
  part("components", "panel", "Panel", "Chat Assistant gives the open draft a second, wider editing surface. With no draft, the panel lists session activity.", screen("Panel"), "Panel", ".panel", ["page", "details"], ["draft", "session"], [chat]),
  part("components", "feed", "Feed", "See why the agent stopped, change a field, then confirm, ask the agent or let it do this alone within a limit.", screen("Feed"), "Feed", ".feed", ["screens/feed", "screens/limits"], [], [home]),
  part("components", "agenda", "Agenda", "The agenda puts proposed changes beside the day's meetings so a conflict is visible before confirmation.", screen("Agenda"), "Agenda", ".agenda", ["screens/feed"], [], [home]),
  part("components", "sidebar", "Sidebar", "Navigate between views, search actions and prefill a task from the quick actions list.", screen("Sidebar"), "Sidebar", ".rail", ["sidebar", "workspace"], ["expanded", "collapsed"]),
  part("components", "details", "Details", "Pip's activity, connected accounts and available tools share a compact side panel.", screen("Details"), "AgentSide", ".side", ["details"], ["empty", "active"], [home]),
  part("components", "view", "View", "A request with no card builds a view from charts, diagrams, tables and text. The request stays on screen while the parts arrive.", "src/views/ViewCard.tsx", "ViewCard", ".vw", ["views/views", "views/chart", "views/line", "views/flow", "views/steps", "views/timeline", "views/table", "views/matrix", "screens/card-frame"], ["charts", "lists", "recipe", "flow", "trip", "broad", "building", "cut", "none"]),
  part("components", "record", "Record", "A completed task and a message passed to the agent leave distinct records in the same thread.", screen("Record"), "RecordLine", ".rec", ["page", "screens/limits"], ["ran", "sent"]),
];

const cardInfo = {
  mail: ["Mail", ".mail", "Check recipients, edit the subject and body, and review the attachment before sending."],
  message: ["Message", ".msg", "Pick the team channel and check who will see the message before posting."],
  event: ["Event", ".ev", "Compare guest availability, move the meeting and check the selected time."],
  "time-off": ["Time off", ".to", "Adjust both ends of a leave request and check the team calendar for overlapping dates."],
  issue: ["Issue", ".is", "Edit the issue title, description, assignee, priority and status in one place."],
  calculator: ["Calculator", ".calc", "Edit an arithmetic expression and check the result."],
  venmo: ["Venmo", ".venmo", "Review the recipient, amount and note for a simulated payment."],
  robinhood: ["Robinhood", ".rh", "Check the stock, quantity and order direction before confirming a simulated trade."],
  amazon: ["Amazon", ".amz", "Approve the usual product at a glance, or compare up to three before confirming a simulated order."],
  "pull-request": ["GitHub", ".pr", "Read a pull request's description and its code, then approve it, comment on it or request changes."],
} as const satisfies Record<typeof cards[number], readonly [string, string, string]>;

const lookAlikes = cards.map((id) => {
  const [title, selector, purpose] = cardInfo[id];
  const states = [...new Set(examples.filter((example) => example.card === id).map((example) => example.state ?? example.mode))];
  return part("look-alikes", id, title, purpose, `cards/${id}/Card.tsx`, "Card", selector, [], states);
});

const screens = [
  part("screens", home, "Agent Home", "Start a task, review the agent's proposals and follow the day's activity in one workspace.", screen("AgentHome"), "AgentHome", "#home", ["workspace", "page", "screens/feed"], [], []),
  part("screens", chat, "Chat Assistant", "Ask about the review files, draft a reply and inspect the fields before you confirm.", screen("ChatAssistant"), "ChatAssistant", "#chat", ["page", "workspace"], [], []),
  part("screens", "settings", "Settings", "Try a local display name and switch the workspace theme. The profile stays in this browser.", screen("Settings"), "Settings", ".sheet[aria-labelledby]", ["sidebar"]),
];

export const library = [...foundations, ...primitives, ...components, ...lookAlikes, ...screens];
export const pageUrl = (item: Entry) => `/design-system/${item.group}/${item.id}`;
export function findEntry(id: string): Entry {
  const item = library.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`Unknown design system entry: ${id}`);
  return item;
}
export const statesOf = (item: Entry) => item.id === "card-frame" ? findEntry("mail").states : item.states;
