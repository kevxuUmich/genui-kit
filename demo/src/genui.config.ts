import { defineConfig } from "genui-kit";
import { eventQuery } from "../cards/event/logic";
import { channelQuery } from "../cards/message/logic";
import { boardQuery } from "../cards/issue/logic";
import { timeOffQuery } from "../cards/time-off/logic";
import { readIssue } from "./parse/issue";
import { readRange } from "./parse/range";
import { readTimes } from "./parse/times";

export default defineConfig({
  question: "What is the person asking the assistant to do?",
  none: "Too short, unclear, or none of these yet",
  thresholds: { model: { commitAt: 0.7 }, offline: { commitAt: 0.6 } },
  actions: {
    send_email: {
      label: "Send an email",
      criterion: "Sending an email message to one or more people",
      examples: [
        "email dana the q3 deck",
        "email the notes",
        "send the roadmap",
        "mail the agenda",
        "reply to the email",
        "forward the invoice",
        "draft an email",
      ],
      pins: ["send an email"],
      tool: "mail_send",
      fields: {
        to: { label: "To", kind: "entity", lookup: "contact", many: true, required: true },
        attachment: { label: "Attachment", kind: "entity", lookup: "file" },
        subject: { label: "Subject", kind: "text", required: true },
        body: { label: "Message", kind: "text", required: true },
      },
    },
    post_message: {
      label: "Post a message",
      criterion: "Posting a message to a team chat channel",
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
      contextQuery: channelQuery,
      fields: {
        channel: { label: "Channel", kind: "entity", lookup: "channel", required: true },
        message: { label: "Message", kind: "text", required: true },
      },
    },
    create_event: {
      label: "Create an event",
      criterion: "Putting a new event on the person's calendar",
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
      fields: {
        title: { label: "Title", kind: "text", required: true },
        start: { label: "Starts", kind: "parsed", required: true },
        end: { label: "Ends", kind: "parsed", required: true },
        guests: { label: "Guests", kind: "entity", lookup: "contact", many: true },
      },
      parse: readTimes,
      contextQuery: eventQuery,
    },
    request_time_off: {
      label: "Request time off",
      criterion: "Asking for days away from work, such as a vacation or leave",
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
      criterion: "Filing a bug, task or issue in the team's tracker",
      examples: [
        "dana should fix the login redirect, high priority",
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
  },
});
