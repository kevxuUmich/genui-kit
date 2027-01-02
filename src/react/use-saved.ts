import { useSyncExternalStore } from "react";
import { savedText } from "./saved";

const never = () => () => undefined;

export const useSaved = (key: string): string | null => useSyncExternalStore(never, () => savedText(key), () => null);
