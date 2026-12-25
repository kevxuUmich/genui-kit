import type { AllowanceDraft, AllowanceStatus, Reason } from "@kevinxu-cmd/genui-kit";
import { useAllowances } from "@kevinxu-cmd/genui-kit/react";
import { useState } from "react";
import { callAsAgent, localTransport } from "../local-route";
import { today, zone } from "./Agenda";
import { approvals, reorderOf, type Approval } from "./feed-items";
import { grantedText, reasonText, spendText, spentText } from "./limits";
import { metaOf, withUndo, type Entry, type Undo } from "./Record";

type Done = Entry & { id: number };
export type Waiting = Approval & { leaving?: boolean };
export type Agent = ReturnType<typeof useAgent>;

const HOLD = { action: "create_event", key: "focus-hold" };
const hold: Done = {
  id: 0,
  kind: "alone",
  title: "Held 4 to 5 PM for focus time",
  detail: "Nobody approved this. It is private and can be undone.",
  meta: metaOf(HOLD.action),
  run: HOLD,
  undo: "ready",
};
const next = reorderOf(today, zone);
const sending = () => ({ signal: new AbortController().signal, messageId: crypto.randomUUID(), timeZone: zone });

const reordered = (status: AllowanceStatus | undefined, key: string): Entry => ({
  kind: "alone",
  title: next.heading.replace("Reorder", "Reordered"),
  detail: `Nobody approved this. It ran inside your limit${status ? `: ${spentText(status)}` : ""}.`,
  meta: metaOf(next.action),
  amount: spendText(next.reasons),
  run: { action: next.action, key },
});

const isReorder = (item: Waiting) => item.action === next.action && item.leaving !== true;

function stopped(waiting: Waiting[], reasons: Reason[]): Waiting[] {
  if (!waiting.some(isReorder)) return [...waiting, { ...next, id: `reorder-${crypto.randomUUID()}`, reasons }];
  return waiting.map((item) => (isReorder(item) ? { ...item, reasons } : item));
}

export function useAgent() {
  const { list, grant, revoke, reload } = useAllowances({ transport: localTransport });
  const [done, setDone] = useState<Done[]>([hold]);
  const [waiting, setWaiting] = useState<Waiting[]>(() => approvals(today, zone));
  const [said, say] = useState("");
  const [busy, setBusy] = useState(false);
  const add = (entry: Entry) => { setDone((entries) => [...entries, { ...entry, id: entries.length }]); };
  const mark = (key: string, undo: Undo) => { setDone((entries) => entries.map((entry) => withUndo(entry, key, undo))); };
  const drop = (id: string) => { setWaiting((items) => items.filter((item) => item.id !== id)); };
  const leave = (id: string) => { setWaiting((items) => items.map((item) => (item.id === id ? { ...item, leaving: true } : item))); };
  const undo = async ({ run }: Entry) => {
    if (!run) return;
    mark(run.key, "undoing");
    const answer = await localTransport.undo(run, sending()).catch(() => ({ ok: false }));
    mark(run.key, answer.ok ? "undone" : "failed");
  };
  const reorder = async () => {
    setBusy(true);
    const answer = await callAsAgent(next.tool, next.args);
    if (answer.status === "ran") {
      const statuses = await localTransport.allowances(sending());
      const status = statuses.find(({ allowance }) => allowance.id === answer.allowance?.id);
      add(reordered(status, answer.key));
      reload();
      say(`Reordered without asking you${status ? `. ${spentText(status)}` : ""}.`);
    } else if (answer.status === "ask") {
      setWaiting((items) => stopped(items, answer.reasons));
      say(`${reasonText(next.action, answer.reasons) ?? "Stopped."} It needs your decision.`);
    } else say("The reorder did not run.");
    setBusy(false);
  };
  const allow = async (limit: AllowanceDraft) => { say((await grant(limit)) ? grantedText(limit) : "The limit was not saved. The agent will keep asking you."); };
  const takeBack = async (id: string) => { say((await revoke(id)) ? "Taken back. The agent asks you again from now on." : "The limit was not taken back. Try again."); };
  const held = done.some(({ run, undo: state }) => run === HOLD && state !== "undone");
  return { list, done, waiting, said, busy, held, add, mark, drop, leave, undo, reorder, allow, takeBack };
}
