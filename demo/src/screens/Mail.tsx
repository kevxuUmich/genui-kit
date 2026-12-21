import type { ReactElement } from "react";
import { Card, type MailProps } from "../../cards/mail/Card";
import { attachmentOf } from "../../cards/mail/logic";
import deck from "../data/q3-deck.svg";
import roadmap from "../data/roadmap.svg";

const previews = new Map([
  ["q3-deck", { src: deck, alt: "Q3 revenue rose from $1.2M in July to $1.5M in August and $1.8M in September." }],
  ["roadmap", { src: roadmap, alt: "2027 roadmap. Search in Q1, shared folders in Q2, reporting in Q3 and integrations in Q4." }],
]);

export function Mail(props: MailProps): ReactElement {
  const file = attachmentOf(props.fields);
  return <Card {...props} preview={file ? previews.get(file.id) : undefined} />;
}
