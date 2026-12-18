import type { LookAlikeProps } from "genui-kit/react";
import { useState, type ReactElement } from "react";
import { channelOf, initials, membersText, messageOf, postLabel, toneOf, type MessageContext, type MessageFields } from "./logic";

export type MessageProps = LookAlikeProps<MessageFields, MessageContext>;

export function Head({ fields, context }: { fields: MessageFields; context: MessageContext | null }): ReactElement {
  const channel = channelOf(fields);
  return (
    <div className="msg-head">
      <span className={channel ? "msg-channel" : "msg-channel msg-none"}>{channel ? channel.label : "No channel yet"}</span>
      {context ? <span className="msg-members">{membersText(context.members)}</span> : null}
    </div>
  );
}

export function Avatar({ name }: { name: string }): ReactElement {
  return <span className="msg-avatar" data-tone={toneOf(name)} aria-hidden="true">{initials(name)}</span>;
}

function Draft({ fields, set, mode, rows }: Pick<MessageProps, "fields" | "set" | "mode"> & { rows: number }): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const value = messageOf(fields);
  return (
    <textarea
      className="msg-text"
      aria-label={postLabel(fields)}
      placeholder={mode === "record" ? undefined : "Write a message"}
      rows={rows}
      readOnly={mode === "record"}
      value={draft ?? value}
      onFocus={() => { setDraft(value); }}
      onBlur={() => { setDraft(null); }}
      onChange={(event) => {
        setDraft(event.target.value);
        set({ message: event.target.value });
      }}
    />
  );
}

export function NewPost({ as: Tag, rows, ...props }: Pick<MessageProps, "fields" | "set" | "mode"> & { as: "li" | "div"; rows: number }): ReactElement {
  return (
    <Tag className="msg-post msg-new">
      <span className="msg-avatar" data-tone="you" aria-hidden="true">Y</span>
      <div className="msg-main">
        <p className="msg-meta">
          <span className="msg-author">You</span>
          {props.mode === "record" ? null : <span className="msg-badge">Not sent yet</span>}
        </p>
        <Draft {...props} rows={rows} />
      </div>
    </Tag>
  );
}
