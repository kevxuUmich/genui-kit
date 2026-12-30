import { defineConfig } from "@kevinxu-cmd/genui-kit";
import { readCalculation } from "../cards/calculator/logic";
import { paymentEffects, readPayment } from "../cards/venmo/logic";
import { readTrade, stocks, tradeEffects } from "../cards/robinhood/logic";
import { purchaseEffects, purchaseQuery } from "../cards/amazon/logic";
import { eventEffects, eventQuery } from "../cards/event/logic";
import { mailEffects } from "../cards/mail/logic";
import { channelQuery, messageEffects } from "../cards/message/logic";
import { boardQuery } from "../cards/issue/logic";
import { needsComment, readReview, reviewEffects, reviewQuery } from "../cards/pull-request/logic";
import { timeOffQuery } from "../cards/time-off/logic";
import { teamBoard } from "./data/board";
import { manager } from "./data/people";
import { draftOrder, readOrder } from "./parse/order";
import { readIssue } from "./parse/issue";
import { readRange } from "./parse/range";
import { draftEvent } from "./parse/event";

export default defineConfig({
  question: "What is the person asking the assistant to do?",
  none: "Anything else: a question about how something works or what already happened, a request not to do something, small talk, or text too short to tell",
  thresholds: { model: { commitAt: 0.7 }, offline: { commitAt: 0.58 } },
  actions: {
    calculate: {
      label: "Calculator",
      criterion: "Working out arithmetic or a percentage, or opening the calculator",
      examples: ["calculate", "compute", "multiply", "divide", "what is 20 percent of 50", "what is 15% of 60"],
      pins: ["calculator"],
      tool: "calculator_evaluate",
      effects: () => ({}),
      undo: "not_needed",
      fields: {
        expression: { label: "Expression", kind: "parsed", required: true },
        result: { label: "Result", kind: "parsed", required: true },
      },
      parse: readCalculation,
    },
    send_money: {
      label: "Send money",
      criterion: "Sending a payment to a person using Venmo, including paying back money owed",
      examples: ["venmo", "pay", "send money to alex", "transfer money", "send a payment"],
      pins: ["send money"],
      tool: "venmo_pay",
      effects: paymentEffects,
      fields: {
        recipient: { label: "Recipient", kind: "parsed", required: true },
        amount: { label: "Amount ($)", kind: "parsed", required: true },
        note: { label: "Note", kind: "parsed" },
      },
      parse: readPayment,
    },
    trade_stocks: {
      label: "Trade stocks",
      criterion: "Buying or selling stock in a brokerage account",
      examples: [
        "robinhood",
        "buy shares of stock",
        "sell shares of stock",
        "invest",
        "stock",
        ...stocks.map(({ symbol }) => symbol),
      ],
      pins: ["trade stocks"],
      tool: "robinhood_order",
      effects: tradeEffects,
      alwaysAsk: true,
      fields: {
        side: { label: "Buy or sell", kind: "parsed", required: true },
        symbol: { label: "Stock", kind: "parsed", required: true },
        unit: { label: "Unit", kind: "parsed", required: true },
        quantity: { label: "Quantity", kind: "parsed", required: true },
      },
      parse: readTrade,
    },
    buy_product: {
      label: "Buy a product",
      criterion: "Ordering a physical product from the Amazon store, only when Amazon is named",
      examples: ["buy something from amazon", "order something from amazon", "get something from amazon", "purchase something from amazon"],
      tool: "amazon_order",
      effects: purchaseEffects,
      fields: {
        item: { label: "Item", kind: "parsed", required: true },
        product: { label: "Product", kind: "parsed", required: true },
        quantity: { label: "Quantity", kind: "parsed", required: true },
      },
      parse: readOrder,
      draft: draftOrder,
      contextQuery: purchaseQuery,
    },
    send_email: {
      label: "Send an email",
      criterion: "Sending an email to one or more people, or sending a work document to someone or to the person asking, including a reply, a forward, a follow-up or an email they have only started to ask for",
      examples: [
        "email nora the q3 deck",
        "email the notes",
        "send the roadmap",
        "mail the agenda",
        "reply to the email",
        "forward the invoice",
        "draft an email",
      ],
      pins: ["send an email"],
      tool: "mail_send",
      effects: mailEffects,
      fields: {
        to: { label: "To", kind: "entity", lookup: "contact", many: true, required: true },
        attachment: { label: "Attachment", kind: "entity", lookup: "file" },
        subject: { label: "Subject", kind: "text", required: true },
        body: { label: "Message", kind: "text", required: true },
      },
    },
    post_message: {
      label: "Post a message",
      criterion: "Telling a team or a channel something in team chat",
      examples: [
        "tell the team standup moved to 10:30",
        "tell the team",
        "post in #eng",
        "let design know",
        "message the channel",
        "ping the team",
        "announce in #team",
      ],
      pins: ["post a message"],
      tool: "chat_post_message",
      effects: messageEffects,
      contextQuery: channelQuery,
      fields: {
        channel: { label: "Channel", kind: "entity", lookup: "channel", required: true },
        message: { label: "Message", kind: "text", required: true },
      },
    },
    create_event: {
      label: "Create an event",
      criterion: "Putting a meeting, call, meal or other plan on the person's calendar",
      examples: [
        "lunch with sam friday at noon",
        "lunch friday",
        "an hour tomorrow at 3",
        "book a call",
        "schedule a meeting",
        "coffee thursday",
        "add to my calendar",
      ],
      pins: ["create an event"],
      tool: "calendar_create_event",
      effects: eventEffects,
      undo: "binding",
      fields: {
        title: { label: "Title", kind: "text", required: true },
        start: { label: "Starts", kind: "parsed", required: true },
        end: { label: "Ends", kind: "parsed", required: true },
        guests: { label: "Guests", kind: "entity", lookup: "contact", many: true },
      },
      draft: draftEvent,
      contextQuery: eventQuery,
    },
    request_time_off: {
      label: "Request time off",
      criterion: "Asking for days away from work, or saying they will be away, such as a vacation, leave or sick day",
      examples: [
        "out dec 21 through jan 1",
        "take friday off",
        "vacation in march",
        "out monday",
        "pto next week",
        "sick leave",
        "out of office",
      ],
      pins: ["request time off"],
      tool: "hr_request_time_off",
      effects: () => ({ reaches: [manager] }),
      fields: {
        from: { label: "From", kind: "parsed", required: true },
        to: { label: "To", kind: "parsed", required: true },
        note: { label: "Note", kind: "text" },
      },
      parse: readRange,
      contextQuery: timeOffQuery,
    },
    create_issue: {
      label: "Create an issue",
      criterion: "Filing a bug, task or issue in the team's tracker, or reporting that something is broken",
      examples: [
        "nora should fix the login redirect, high priority",
        "file a bug",
        "new ticket",
        "add a task",
        "should fix",
        "it crashes",
        "broken link",
        "high priority",
      ],
      pins: ["create an issue"],
      tool: "tracker_create_issue",
      effects: () => ({ reaches: [teamBoard] }),
      fields: {
        title: { label: "Title", kind: "text", required: true },
        description: { label: "Description", kind: "text" },
        assignee: { label: "Assignee", kind: "entity", lookup: "contact" },
        priority: { label: "Priority", kind: "parsed" },
        status: { label: "Status", kind: "parsed" },
        position: { label: "Position", kind: "parsed" },
      },
      parse: (text) => readIssue(text),
      contextQuery: boardQuery,
    },
    review_pull_request: {
      label: "Review a pull request",
      criterion: "Giving a review on a named pull request (PR): approve it, request changes on it, comment on it, or open it to read",
      examples: [
        "approve jordan's PR",
        "approve jordan's docs pull request",
        "review jordan's PR",
        "review jordan's docs pull request",
        "request changes on jordan's PR",
        "request changes on jordan's docs pull request",
        "leave a comment on jordan's PR",
      ],
      tool: "github_review_pull_request",
      effects: reviewEffects,
      alwaysAsk: true,
      fields: {
        pull: { label: "Pull request", kind: "entity", lookup: "pull", required: true },
        verdict: { label: "Your review", kind: "parsed", required: true },
        comment: { label: "Comment", kind: "parsed", required: needsComment },
      },
      parse: readReview,
      contextQuery: reviewQuery,
    },
  },
});
