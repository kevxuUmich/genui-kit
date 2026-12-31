import { useLayoutEffect, useRef, type RefObject } from "react";
import { canonicalJson, type JsonObject } from "../core";
import { choicesOf, propertiesOf } from "../core/drawing";
import { pictureSites } from "./drawing/fill";
import { openPage, type Page } from "./drawing/page";
import type { Drawing } from "./use-drawing";
import { useLatest } from "./use-latest";

export function useDrawnFrame({ html, spec, tool, values }: Drawing, onChange: (patch: JsonObject) => void): RefObject<HTMLIFrameElement | null> {
  const frame = useRef<HTMLIFrameElement>(null);
  const page = useRef<Page>(null);
  const latest = useLatest({ spec, tool, values, onChange });
  const sites = pictureSites(spec, values);
  const shape = JSON.stringify(spec);
  const filled = canonicalJson(values);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const live = latest.current;
    const opened = openPage(element, html, live.spec, live.values, (field, value) => {
      const { tool: owner, spec: { fields }, onChange: change } = latest.current;
      const choice = fields[field]?.kind === "choice" ? choicesOf(propertiesOf(owner.schema)[field]).find(({ id }) => id === value) : undefined;
      change({ [field]: choice ? choice.value : value });
    });
    page.current = opened;
    const fit = () => { element.style.height = `${String(Math.ceil(opened.doc.body.getBoundingClientRect().height))}px`; };
    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(opened.doc.body);
    return () => {
      sizes.disconnect();
      page.current = null;
    };
  }, [html, shape, sites, latest]);
  useLayoutEffect(() => { page.current?.fill(latest.current.values); }, [filled, latest]);
  return frame;
}
