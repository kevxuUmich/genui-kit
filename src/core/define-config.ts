import type { GenuiConfig } from "./types";

export function defineConfig<const C extends GenuiConfig>(config: C): C {
  return config;
}
