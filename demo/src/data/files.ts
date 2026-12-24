import type { Candidate } from "@kevinxu-cmd/genui-kit";

const file = (id: string, name: string, folder: string): Candidate => ({ id, label: name, detail: folder, value: id });

export const files: Candidate[] = [
  file("q3-deck", "Q3 deck.pdf", "Finance / Quarterly reviews"),
  file("q3-notes", "Q3 review notes.docx", "Finance / Quarterly reviews"),
  file("roadmap", "Roadmap 2027.pdf", "Product / Planning"),
  file("friday-notes", "Notes from Friday.docx", "Team / Meetings"),
  file("offsite", "Offsite agenda.docx", "Team / Events"),
];

export const reviewFiles = files.filter((item) => item.id.startsWith("q3-"));
