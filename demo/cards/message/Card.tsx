import type { ReactElement } from "react";
import { Channel } from "./Channel";
import { Head, NewPost, type MessageProps } from "./parts";
import "./card.css";

export function Card(props: MessageProps): ReactElement {
  if (props.size === "panel") return <Channel {...props} />;
  const { fields, set, mode } = props;
  return (
    <div className="msg" data-size="card">
      <Head {...props} />
      <NewPost as="div" rows={2} fields={fields} set={set} mode={mode} />
    </div>
  );
}
