import type { ReactElement } from "react";
import { pauseScenes, useScenes, useStill } from "./use-scene";

export function PauseControl(): ReactElement | null {
  const { paused, stopped } = useScenes();
  const calm = useStill();
  if (calm) return null;
  return (
    <button type="button" className="pause" disabled={stopped.chat && stopped.home} onClick={() => { pauseScenes(!paused); }}>
      <svg className="i" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d={paused ? "M7.5 5.6v8.8l7-4.4z" : "M7.5 5.5v9M12.5 5.5v9"} />
      </svg>
      {paused ? "Play the scenes" : "Pause the scenes"}
    </button>
  );
}
