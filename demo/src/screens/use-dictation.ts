import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { needsLocalSpeech, prepareSpeech, problem, Recognizer, type Recognition } from "./speech";

type Session = { recognition: Recognition; started: boolean };

function abort(active: RefObject<Session | null>) {
  const session = active.current;
  active.current = null;
  if (session?.started) session.recognition.abort();
}

export function useDictation(draft: string, commit: (text: string) => void, limit: number) {
  const active = useRef<Session | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const [notice, report] = useState("");
  function show(text: string | null) {
    setPreview(text);
    if (text === null) setStopping(false);
  }
  function cancel() {
    abort(active);
    show(null);
    report("");
  }
  const hide = useEffectEvent(() => {
    if (document.hidden) cancel();
  });
  useEffect(() => {
    if (!Recognizer) return;
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      abort(active);
    };
  }, []);
  function receive({ results }: SpeechRecognitionEvent) {
    const words = Array.from(results, (result) => result[0]?.transcript ?? "").join("").trim();
    if (!words) return;
    const text = [draft.trimEnd(), words].filter(Boolean).join(" ");
    show(text.slice(0, limit));
    if (results[results.length - 1]?.isFinal) {
      if (text.length > limit) report("Message too long. Try a shorter phrase.");
      else commit(text);
    }
  }
  function toggle() {
    if (active.current?.started) {
      setStopping(true);
      active.current.recognition.stop();
      return;
    }
    cancel();
    void start(active, draft, receive, show, report);
  }
  return { supported: Boolean(Recognizer), preview, stopping, notice, toggle, cancel };
}

async function start(
  active: RefObject<Session | null>, draft: string, receive: (event: SpeechRecognitionEvent) => void,
  show: (text: string | null) => void, report: (message: string) => void,
) {
  if (!Recognizer) return;
  try {
    const recognition = new Recognizer();
    const session = { recognition, started: false };
    active.current = session;
    const current = () => active.current === session;
    recognition.lang = document.documentElement.lang || navigator.language;
    if (needsLocalSpeech()) {
      recognition.lang = navigator.language.startsWith("en-") ? navigator.language : "en-US";
      const notice = await prepareSpeech(Recognizer, recognition.lang, current, report);
      if (!current()) return;
      if (notice) {
        active.current = null;
        report(notice);
        return;
      }
      recognition.processLocally = true;
    }
    recognition.interimResults = true;
    recognition.onresult = (event) => { if (current()) receive(event); };
    recognition.onerror = ({ error }) => { if (current()) report(problem(error)); };
    recognition.onend = () => {
      if (!current()) return;
      active.current = null;
      show(null);
    };
    show(draft);
    recognition.start();
    session.started = true;
  } catch {
    active.current = null;
    show(null);
    report(problem("audio-capture"));
  }
}
