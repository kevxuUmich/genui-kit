import { useSyncExternalStore } from "react";
import { savedText } from "./saved";

const never = () => () => undefined;

export const useSaved = (key: string | null): string | null => useSyncExternalStore(never, () => (key === null ? null : savedText(key)), () => null);
