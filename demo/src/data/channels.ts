import type { Candidate } from "@kevinxu-cmd/genui-kit";

const channel = (name: string, about: string): Candidate => ({ id: name, label: `#${name}`, detail: about, value: name });

export const channels: Candidate[] = [
  channel("team", "Everyone on the team"),
  channel("demo", "Product walkthroughs and feedback"),
  channel("design", "Design reviews and critiques"),
  channel("eng", "Engineering"),
  channel("launch", "The spring launch"),
];
