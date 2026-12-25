import type { Candidate, Party } from "@kevinxu-cmd/genui-kit";

const person = (id: string, name: string, email: string): Candidate => ({ id, label: name, detail: email, value: email });

export const people: Candidate[] = [
  person("dana-lee", "Dana Lee", "dana.lee@company.example"),
  person("dana-ortiz", "Dana Ortiz", "dana.ortiz@company.example"),
  person("sam-rivera", "Sam Rivera", "sam.rivera@company.example"),
  person("maya-chen", "Maya Chen", "maya.chen@company.example"),
  person("priya-shah", "Priya Shah", "priya.shah@company.example"),
];

export const manager: Party = { id: "maya-chen", label: "Maya Chen" };
