import type { MailContext, MailFields } from "./logic";

export const fixture: { fields: MailFields; context: MailContext | undefined } = {
  fields: {
    to: [
      { id: "nora-lee", label: "Nora Lee", detail: "nora.lee@company.example", value: "nora.lee@company.example" },
      { id: "sam-rivera", label: "Sam Rivera", detail: "sam.rivera@company.example", value: "sam.rivera@company.example" },
    ],
    attachment: { id: "q3-deck", label: "Q3 deck.pdf", detail: "Finance / Quarterly reviews", value: "q3-deck" },
    subject: "Q3 deck",
    body: "Hi Nora and Sam,\n\nHere's the Q3 deck. I'll walk through it on Friday, so send any questions before then.\n\nThanks",
  },
  context: undefined,
};
