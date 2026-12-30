import type { ReactElement } from "react";
import { Card, type ReviewProps } from "../../cards/pull-request/Card";
import inviteLimit from "../data/invite-limit.png";

const pictures = { "invite-limit": { src: inviteLimit, width: 1440, height: 690 } };

export function PullRequest(props: ReviewProps): ReactElement {
  return <Card {...props} pictures={pictures} />;
}
