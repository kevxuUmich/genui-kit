import { useLayoutEffect, useSyncExternalStore } from "react";
import { library, pageUrl } from "../../../demo/library";

function inspect() {
  const label = document.createElement("a");
  label.className = "inspect-label";
  label.target = "_top";
  label.hidden = true;
  document.body.append(label);
  let selected: Element | undefined;
  function move(event: PointerEvent) {
    if (!(event.target instanceof Element) || event.target === label) return;
    const parts = library.filter((part) => part.group !== "foundations" && part.group !== "screens");
    const node = event.target.closest(parts.map((item) => item.selector).join(","));
    if (!node || node === selected) return;
    const part = parts.find((item) => node.matches(item.selector));
    if (!part) return;
    selected?.removeAttribute("data-inspected");
    selected = node;
    selected.setAttribute("data-inspected", "");
    const box = node.getBoundingClientRect();
    label.hidden = false;
    label.style.top = `${String(Math.max(0, box.top - 26))}px`;
    label.style.left = `${String(Math.max(0, Math.min(box.left, innerWidth - 140)))}px`;
    label.href = pageUrl(part);
    label.textContent = part.title;
  }
  document.addEventListener("pointermove", move);
  return () => {
    document.removeEventListener("pointermove", move);
    selected?.removeAttribute("data-inspected");
    label.remove();
  };
}

export function usePreviewPage(name: string, params: URLSearchParams) {
  const ready = useSyncExternalStore(() => () => undefined, () => true, () => false);
  useLayoutEffect(() => {
    document.documentElement.dataset.preview = params.get("theme") === "dark" ? "dark" : "light";
    if (!ready) return;
    if (name === "settings") document.querySelector<HTMLDialogElement>(".sheet[aria-labelledby]")?.showModal();
    if (params.get("inspect") === "true") return inspect();
  }, [name, ready, params]);
  return ready;
}
