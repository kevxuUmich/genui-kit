import { isJsonObject, type JsonValue, type Party } from "@kevinxu-cmd/genui-kit";
import { COLUMNS, type BoardContext, type BoardIssue } from "../../cards/issue/logic";

const issue = (id: string, title: string, status: string, priority: string | null, assignee: string | null): BoardIssue => ({ id, title, status, priority, assignee });

const board: BoardContext = {
  columns: COLUMNS,
  issues: [
    issue("ENG-138", "Password reset email lands in spam", "todo", "high", "Maya Chen"),
    issue("ENG-135", "Avatar upload fails on large images", "todo", "medium", null),
    issue("ENG-140", "Session expires during checkout", "prog", "urgent", "Sam Rivera"),
    issue("ENG-133", "Contrast of the settings page in dark mode", "prog", "low", "Priya Shah"),
    issue("ENG-136", "Rate limit the invite endpoint", "rev", "high", "Sam Rivera"),
    issue("ENG-131", "Empty state for saved searches", "rev", null, "Maya Chen"),
    issue("ENG-124", "Move billing webhooks to the queue", "done", "medium", "Dana Lee"),
    issue("ENG-121", "Weekly digest uses the wrong time zone", "done", "high", "Priya Shah"),
  ],
  nextId: "ENG-142",
};

export const teamBoard: Party = { id: "ENG", label: "the team's board" };

export function boardContext(query: JsonValue): BoardContext | null {
  return isJsonObject(query) && query.board === "ENG" ? board : null;
}
