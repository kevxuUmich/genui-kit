import type { View } from "genui-kit";
import type { Generated } from "genui-kit/react";

export function latestOf(views: Generated[], ids: string[]): View | undefined {
  const latest = views.findLast(({ id, parts }) => ids.includes(id) && parts.length > 0);
  return latest && { title: latest.title, lead: latest.lead, parts: latest.parts };
}
