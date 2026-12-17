import type { LookAlikeProps } from "genui-kit/react";
import { useId, useRef, type ReactElement } from "react";
import { ComposeWindow } from "./ComposeWindow";
import { attachmentOf, recipients, textOf, without, type MailContext, type MailFields } from "./logic";
import { FileChip, Line, People, Text } from "./parts";
import "./card.css";

export type MailProps = LookAlikeProps<MailFields, MailContext>;

export function Card(props: MailProps): ReactElement {
  return props.size === "panel" ? <ComposeWindow {...props} /> : <Compact {...props} />;
}

function Compact({ fields, set, mode }: MailProps): ReactElement {
  const id = useId();
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const editable = mode !== "record";
  const people = recipients(fields);
  const file = attachmentOf(fields);
  return (
    <div className="mail" data-size="card">
      <div className="mail-row">
        <span className="mail-key" id={`${id}-to`}>To</span>
        <People
          people={people}
          labelledBy={`${id}-to`}
          editable={editable}
          addresses={false}
          onRemove={(person) => { set({ to: without(people, person.id) }); }}
          onEmptied={() => subject.current?.focus()}
        />
      </div>
      <div className="mail-row">
        <label className="mail-key" htmlFor={`${id}-subject`}>Subject</label>
        <Line id={`${id}-subject`} ref={subject} className="mail-subject" value={textOf(fields, "subject")} readOnly={!editable} onChange={(value) => { set({ subject: value }); }} />
      </div>
      <Text ref={body} className="mail-body" aria-label="Message body" rows={5} value={textOf(fields, "body")} readOnly={!editable} onChange={(value) => { set({ body: value }); }} />
      {file ? <FileChip file={file} editable={editable} onRemove={() => { body.current?.focus(); set({ attachment: null }); }} /> : null}
    </div>
  );
}
