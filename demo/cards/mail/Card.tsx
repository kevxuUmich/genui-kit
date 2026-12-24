import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useId, useRef, type ReactElement } from "react";
import { attachmentOf, recipients, textOf, windowTitle, without, type MailContext, type MailFields } from "./logic";
import { FileChip, Line, People, Text, type FilePreview } from "./parts";
import "./card.css";

export type MailProps = LookAlikeProps<MailFields, MailContext>;

export function Card({ fields, set, mode, size, preview }: MailProps & { preview?: FilePreview | undefined }): ReactElement {
  const panel = size === "panel";
  const id = useId();
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const editable = mode !== "record";
  const people = recipients(fields);
  const file = attachmentOf(fields);
  return (
    <div className="mail" data-size={size}>
      {panel ? <div className="mail-bar">{windowTitle(fields)}</div> : null}
      <div className="mail-row">
        <span className="mail-key" id={`${id}-to`}>To</span>
        <People
          people={people}
          labelledBy={`${id}-to`}
          editable={editable}
          addresses={panel}
          onRemove={(person) => { set({ to: without(people, person.id) }); }}
          onEmptied={() => subject.current?.focus()}
        />
      </div>
      <div className="mail-row">
        <label className="mail-key" htmlFor={`${id}-subject`}>Subject</label>
        <Line id={`${id}-subject`} ref={subject} className="mail-subject" placeholder={editable ? "Add a subject" : ""} value={textOf(fields, "subject")} readOnly={!editable} onChange={(value) => { set({ subject: value }); }} />
      </div>
      <Text ref={body} className="mail-body" placeholder={editable ? "Write a message" : ""} aria-label="Message body" rows={panel ? 7 : 3} value={textOf(fields, "body")} readOnly={!editable} onChange={(value) => { set({ body: value }); }} />
      {file ? <FileChip key={file.id} file={file} preview={preview} editable={editable} onRemove={() => { body.current?.focus(); set({ attachment: null }); }} /> : null}
    </div>
  );
}
