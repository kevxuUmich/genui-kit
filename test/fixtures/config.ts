import { defineConfig } from "../../src/core/define-config";

export const config = defineConfig({
  question: "What is the person asking the assistant to do?",
  none: "Too short, unclear, or none of these yet",
  actions: {
    send_email: {
      label: "Send an email",
      criterion: "Sending an email message to one or more people",
      examples: ["email dana the q3 deck", "email sam the notes from friday"],
      pins: ["send an email"],
      tool: "mail_send",
      fields: {
        to: { label: "To", kind: "entity", lookup: "contact", many: true, required: true },
        attachment: { label: "Attachment", kind: "entity", lookup: "file" },
        subject: { label: "Subject", kind: "text", required: true },
        body: { label: "Body", kind: "text", required: true },
      },
    },
    create_event: {
      label: "Create an event",
      criterion: "Putting a new event on the person's calendar",
      examples: ["lunch with sam friday at noon", "an hour with maya tomorrow at 3"],
      tool: "calendar_create_event",
      fields: {
        title: { label: "Title", kind: "text", required: true },
        start: { label: "Starts", kind: "parsed", required: true },
        end: { label: "Ends", kind: "parsed", required: true },
        guests: { label: "Guests", kind: "entity", lookup: "contact", many: true },
      },
    },
    post_message: {
      label: "Post a message",
      criterion: "Posting a message to a team chat channel",
      examples: ["tell the team the build is green", "post in team that standup moved to ten"],
      tool: "chat_post_message",
      fields: {
        channel: { label: "Channel", kind: "entity", lookup: "channel", required: true },
        message: { label: "Message", kind: "text", required: true },
      },
    },
  },
});
