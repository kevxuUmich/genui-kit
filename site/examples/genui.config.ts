import { defineConfig } from "@kevinxu-cmd/genui-kit";

export default defineConfig({
  question: "What does the person want to do?",
  none: "No match yet",
  actions: {
    take_note: {
      label: "Take a note",
      criterion: "Writing down a note",
      examples: ["take a note", "write this down"],
      pins: ["take a note"],
      fields: {
        body: { kind: "text", label: "Note", required: true },
      },
    },
  },
});
