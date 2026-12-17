import type { TimeOffContext, TimeOffFields } from "./logic";

export const fixture: { fields: TimeOffFields; context: TimeOffContext | undefined } = {
  fields: { from: "2026-12-21", to: "2027-01-01" },
  context: {
    today: "2026-12-16",
    daysLeft: 12,
    holidays: [
      { date: "2026-01-01", name: "New Year's Day" },
      { date: "2026-12-25", name: "Christmas Day" },
      { date: "2027-01-01", name: "New Year's Day" },
      { date: "2027-12-25", name: "Christmas Day" },
    ],
    teamOut: [
      { label: "Dana Lee", from: "2026-12-22", to: "2026-12-24" },
      { label: "Priya Shah", from: "2026-12-28", to: "2027-01-08" },
    ],
  },
};
