import type { ReactElement } from "react";
import { contextFor, dayOf, timeOf } from "./logic";
import { Avatar, Head, NewPost, type MessageProps } from "./parts";

export function Channel({ fields, context, set, mode }: MessageProps): ReactElement {
  const around = contextFor(fields, context);
  const recent = around?.recent ?? [];
  const first = recent[0];
  return (
    <div className="msg" data-size="panel">
      <Head fields={fields} context={around} />
      <div className="msg-scroll">
        {first ? <p className="msg-day">{dayOf(first.at)}</p> : null}
        <ol className="msg-posts">
          {recent.map((post) => (
            <li key={`${post.at}-${post.author}`} className="msg-post">
              <Avatar name={post.author} />
              <div className="msg-main">
                <p className="msg-meta">
                  <span className="msg-author">{post.author}</span>
                  <time className="msg-time" dateTime={post.at}>{timeOf(post.at)}</time>
                </p>
                <p className="msg-said">{post.text}</p>
              </div>
            </li>
          ))}
          <NewPost as="li" rows={3} fields={fields} set={set} mode={mode} />
        </ol>
      </div>
      <div className="msg-bar" aria-hidden="true"><i /><i /><i /></div>
    </div>
  );
}
