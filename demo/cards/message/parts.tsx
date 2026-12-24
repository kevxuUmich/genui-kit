import type { Candidate } from "@kevinxu-cmd/genui-kit";
import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useState, type ReactElement } from "react";
import { channelOf, contextFor, initials, membersText, messageOf, postLabel, toneOf, type MessageContext, type MessageFields } from "./logic";

export type MessageProps = LookAlikeProps<MessageFields, MessageContext> & { channels?: Candidate[] };

export function Head({ fields, context, channels, mode, set }: MessageProps): ReactElement {
  const channel = channelOf(fields);
  const around = contextFor(fields, context);
  return (
    <div className="msg-head">
      {channels?.length && mode !== "record" ? (
        <select aria-label="Channel" className="msg-channel" value={channel?.id ?? ""} onChange={(event) => {
          const next = channels.find(({ id }) => id === event.target.value);
          if (next) set({ channel: next });
        }}>
          {!channel ? <option value="" disabled>Choose a channel</option> : null}
          {channels.map((item) => <option key={item.id} value={item.id}>{item.id === channel?.id ? channel.label : item.label}</option>)}
        </select>
      ) : <span className={channel ? "msg-channel" : "msg-channel msg-none"}>{channel ? channel.label : "No channel yet"}</span>}
      {around ? <span className="msg-members">{membersText(around.members)}</span> : null}
    </div>
  );
}

export function Avatar({ name }: { name: string }): ReactElement {
  return <span className="msg-avatar" data-portrait={name} data-tone={toneOf(name)} aria-hidden="true">{initials(name)}</span>;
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
      <span className="msg-avatar" data-portrait="You" data-tone="you" aria-hidden="true">Y</span>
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
