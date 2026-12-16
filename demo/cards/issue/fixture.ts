import type { BoardContext, IssueFields } from "./logic";

export const fixture: { fields: IssueFields; context: BoardContext | undefined } = {
  fields: {
    title: "Fix the login redirect",
    description: "After signing in, people land on the home page instead of the page they came from.",
    assignee: { id: "dana-lee", label: "Dana Lee", detail: "dana.lee@company.example", value: "dana.lee@company.example" },
    priority: "high",
    status: "todo",
    position: 0,
  },
  context: {
    columns: [
      { id: "todo", label: "Todo" },
      { id: "prog", label: "In progress" },
      { id: "rev", label: "In review" },
      { id: "done", label: "Done" },
    ],
    issues: [
      { id: "ENG-138", title: "Password reset email lands in spam", status: "todo", priority: "high", assignee: "Maya Chen" },
      { id: "ENG-135", title: "Avatar upload fails on large images", status: "todo", priority: "medium", assignee: null },
      { id: "ENG-140", title: "Session expires during checkout", status: "prog", priority: "urgent", assignee: "Sam Rivera" },
      { id: "ENG-133", title: "Contrast of the settings page in dark mode", status: "prog", priority: "low", assignee: "Priya Shah" },
      { id: "ENG-136", title: "Rate limit the invite endpoint", status: "rev", priority: "high", assignee: "Sam Rivera" },
      { id: "ENG-131", title: "Empty state for saved searches", status: "rev", priority: null, assignee: "Maya Chen" },
      { id: "ENG-124", title: "Move billing webhooks to the queue", status: "done", priority: "medium", assignee: "Dana Lee" },
      { id: "ENG-121", title: "Weekly digest uses the wrong time zone", status: "done", priority: "high", assignee: "Priya Shah" },
    ],
    nextId: "ENG-142",
  },
};
