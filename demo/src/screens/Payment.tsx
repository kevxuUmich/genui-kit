import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import type { ReactElement } from "react";
import { Card } from "../../cards/venmo/Card";
import type { PaymentFields } from "../../cards/venmo/logic";
import { portraitFor } from "../portraits";

export function Payment(props: LookAlikeProps<PaymentFields, null>): ReactElement {
  const { recipient } = props.fields;
  const portrait = typeof recipient === "string" && recipient.trim() ? portraitFor(recipient) : undefined;
  return <Card {...props} portrait={portrait} />;
}
