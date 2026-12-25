import type { CardView } from "@kevinxu-cmd/genui-kit/react";
import type { ReactElement } from "react";
import { CardFrame, type FrameComposer } from "./CardFrame";
import { Session } from "./Details";

export function Panel({ view, composer, quiet, actions }: { actions: string[]; view: CardView | null; composer: FrameComposer; quiet: boolean }): ReactElement {
  return (
    <aside className="panel" aria-label="Preview">
      {view ? (
        <div className="pv">
          <CardFrame view={view} composer={composer} size="panel" quiet={quiet} />
          <p className="pv-note">Nothing runs from here. {view.runsAlone ? "Run it from the card." : "Confirm the card to run it."}</p>
        </div>
      ) : (
        <Session actions={actions} />
      )}
    </aside>
  );
}
