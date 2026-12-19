import { useLayoutEffect, useState, type RefObject } from "react";

export function useFrame(frame: RefObject<HTMLIFrameElement | null>, desktop: boolean, key: string) {
  const [height, setHeight] = useState(300);
  const [width, setWidth] = useState(720);
  useLayoutEffect(() => {
    const element = frame.current;
    const viewport = element?.parentElement;
    if (!element || !viewport) return;
    const resize = new ResizeObserver(() => {
      setWidth(viewport.clientWidth);
      const body = element.contentDocument?.body;
      if (body?.offsetHeight) setHeight(body.offsetHeight);
    });
    const observe = () => {
      resize.disconnect();
      resize.observe(viewport);
      const body = element.contentDocument?.body;
      if (body) resize.observe(body);
    };
    observe();
    element.addEventListener("load", observe);
    return () => {
      element.removeEventListener("load", observe);
      resize.disconnect();
    };
  }, [frame, key]);
  return { height, scale: desktop ? width / 1280 : 1 };
}
