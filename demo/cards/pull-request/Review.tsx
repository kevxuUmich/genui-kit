import type { LookAlikeProps } from "@kevinxu-cmd/genui-kit/react";
import { useId, useState, type ReactElement } from "react";
import { choosing, commentOf, isStale, verdictOf, VERDICTS, type Pull, type ReviewContext, type ReviewFields } from "./logic";

type Props = Pick<LookAlikeProps<ReviewFields, ReviewContext>, "fields" | "set" | "mode"> & { pull: Pull | null };

function Comment({ fields, set, mode, ask }: Pick<Props, "fields" | "set" | "mode"> & { ask: string }): ReactElement {
  const [draft, edit] = useState<string | null>(null);
  const comment = commentOf(fields);
  return (
    <textarea className="pr-comment" aria-label="Comment" rows={1} placeholder={mode === "record" ? "No comment" : ask} readOnly={mode === "record"} value={draft ?? comment}
      onFocus={() => { edit(comment); }}
      onBlur={() => { edit(null); }}
      onChange={(event) => {
        edit(event.target.value);
        set({ comment: event.target.value });
      }} />
  );
}

export function Review({ fields, set, mode, pull }: Props): ReactElement {
  const id = useId();
  const chosen = verdictOf(fields, pull);
  const { ask } = VERDICTS.find(({ name }) => name === chosen) ?? VERDICTS[0];
  return (
    <div className="pr-review">
      <p className="pr-stale" role="status">{isStale(fields, pull) ? "New commits were pushed since this review was written. Read them, then choose again." : ""}</p>
      <Comment fields={fields} set={set} mode={mode} ask={ask} />
      <fieldset className="pr-verdicts" disabled={mode === "record"}>
        <legend className="pr-legend">Your review</legend>
        {VERDICTS.map(({ name, about }) => (
          <label key={name}>
            <input type="radio" name={id} aria-label={name} aria-describedby={`${id}${name}`} checked={chosen === name} onChange={() => { set(choosing(name, fields, pull)); }} />
            <b>{name}</b>
            <small id={`${id}${name}`}>{about}</small>
          </label>
        ))}
      </fieldset>
    </div>
  );
}
