import type { ReactElement } from "react";
import { Card } from "../../cards/message/Card";
import type { MessageProps } from "../../cards/message/parts";
import { channels } from "../data/channels";

export function Message(props: MessageProps): ReactElement {
  return <Card {...props} channels={channels} />;
}
