import { useId, useRef, type ReactElement } from "react";
import type { MailProps } from "./Card";
import { attachmentOf, recipients, textOf, windowTitle, without } from "./logic";
import { FileChip, Line, People, Text } from "./parts";

export function ComposeWindow({ fields, set, mode }: MailProps): ReactElement {
  const id = useId();
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const editable = mode !== "record";
  const people = recipients(fields);
  const file = attachmentOf(fields);
  return (
    <div className="mail" data-size="panel">
      <div className="mail-bar">
        <span className="mail-dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="mail-title">{windowTitle(fields)}</span>
      </div>
      <div className="mail-row">
        <span className="mail-key" id={`${id}-to`}>To</span>
        <People
          people={people}
          labelledBy={`${id}-to`}
          editable={editable}
          addresses
          onRemove={(person) => { set({ to: without(people, person.id) }); }}
          onEmptied={() => subject.current?.focus()}
        />
      </div>
      <div className="mail-row">
        <label className="mail-key" htmlFor={`${id}-subject`}>Subject</label>
        <Line id={`${id}-subject`} ref={subject} className="mail-subject" value={textOf(fields, "subject")} readOnly={!editable} onChange={(value) => { set({ subject: value }); }} />
      </div>
      <Text ref={body} className="mail-body" aria-label="Message body" rows={12} value={textOf(fields, "body")} readOnly={!editable} onChange={(value) => { set({ body: value }); }} />
      {file ? <FileChip file={file} editable={editable} onRemove={() => { body.current?.focus(); set({ attachment: null }); }} /> : null}
      <div className="mail-tools" aria-hidden="true"><i /><i /><i /><i /><i /></div>
    </div>
  );
}
