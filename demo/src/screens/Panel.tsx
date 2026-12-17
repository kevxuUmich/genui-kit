import type { CardView } from "genui-kit/react";
import type { ReactElement } from "react";
import { CardFrame, type FrameComposer } from "./CardFrame";
import { PanelIdle } from "./Wireframe";

export function Panel({ view, composer }: { view: CardView | null; composer: FrameComposer }): ReactElement {
  return (
    <aside className="panel" aria-label="Preview">
      {view ? (
        <div className="pv">
          <CardFrame view={view} composer={composer} size="panel" />
          <p className="pv-note">Nothing runs from here. Confirm the card to run it.</p>
        </div>
      ) : (
        <PanelIdle />
      )}
    </aside>
  );
}
