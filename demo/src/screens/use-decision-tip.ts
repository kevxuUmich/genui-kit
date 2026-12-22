import { useLayoutEffect, useRef, useState, type RefObject } from "react";

function position(rect: DOMRect, tip: HTMLElement): void {
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const left = Math.min(width - tip.offsetWidth - 12, rect.left + (rect.width - tip.offsetWidth) / 2);
  const below = height - rect.bottom;
  const above = rect.top;
  const up = below < tip.scrollHeight + 20 && above > below;
  tip.style.maxHeight = `${String(Math.max(0, (up ? above : below) - 16))}px`;
  tip.style.left = `${String(Math.max(12, left))}px`;
  tip.style.top = `${String(up ? rect.top - tip.offsetHeight - 4 : rect.bottom + 4)}px`;
}

function usePosition(button: RefObject<HTMLButtonElement | null>, tip: RefObject<HTMLDivElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const anchor = button.current;
    const popup = tip.current;
    if (!open || !anchor || !popup) return;
    const update = () => {
      const rect = anchor.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight || !rect.width) popup.hidePopover();
      else position(rect, popup);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.stopPropagation();
      popup.hidePopover();
    };
    const observer = new ResizeObserver(update);
    observer.observe(anchor);
    observer.observe(popup);
    update();
    window.addEventListener("keydown", escape, true);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [button, tip, open]);
}

export function useDecisionTip() {
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => { window.clearTimeout(timer.current); };
  const show = () => {
    cancel();
    tip.current?.showPopover();
  };
  const leave = () => {
    cancel();
    timer.current = window.setTimeout(() => {
      if (!pinned.current && !button.current?.matches(":focus-visible")) tip.current?.hidePopover();
    }, 150);
  };
  usePosition(button, tip, open);
  useLayoutEffect(() => () => { window.clearTimeout(timer.current); }, []);
  return {
    button, tip, open, show, leave, cancel,
    toggle: () => {
      if (pinned.current) tip.current?.hidePopover();
      else {
        pinned.current = true;
        show();
      }
    },
    changed: (visible: boolean) => {
      if (!visible) pinned.current = false;
      setOpen(visible);
    },
  };
}
