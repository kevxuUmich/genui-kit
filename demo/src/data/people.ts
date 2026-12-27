import type { Candidate, Party } from "@kevinxu-cmd/genui-kit";

const person = (id: string, name: string, email: string): Candidate => ({ id, label: name, detail: email, value: email });

export const people: Candidate[] = [
  person("nora-lee", "Nora Lee", "nora.lee@company.example"),
  person("nora-ortiz", "Nora Ortiz", "nora.ortiz@company.example"),
  person("sam-rivera", "Sam Rivera", "sam.rivera@company.example"),
  person("maya-chen", "Maya Chen", "maya.chen@company.example"),
  person("priya-shah", "Priya Shah", "priya.shah@company.example"),
];

export const manager: Party = { id: "maya-chen", label: "Maya Chen" };
