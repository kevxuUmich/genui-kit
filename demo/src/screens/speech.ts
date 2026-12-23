export type Recognition = {
  lang: string;
  interimResults: boolean;
  processLocally: boolean;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type LocalOptions = { langs: string[]; processLocally: true };
type SpeechEngine = {
  new (): Recognition;
  available?: (options: LocalOptions) => Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  install?: (options: LocalOptions) => Promise<boolean>;
};

const browser = globalThis as { SpeechRecognition?: SpeechEngine; webkitSpeechRecognition?: SpeechEngine };
export const Recognizer = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

const settings = "Open brave://settings/privacy in a regular window and enable On-device speech recognition.";
const setup = settings + " If missing, enable brave://flags/#brave-on-device-speech-recognition and relaunch Brave.";

export function needsLocalSpeech() {
  return "brave" in navigator && !/Android/u.test(navigator.userAgent);
}

export async function prepareSpeech(engine: SpeechEngine, lang: string, current: () => boolean, report: (message: string) => void) {
  const options: LocalOptions = { langs: [lang], processLocally: true };
  try {
    if (!engine.available) return setup;
    const status = await engine.available(options);
    if (status === "available") return "";
    if (status === "downloading") return "Brave is downloading the speech model. Try again when it finishes.";
    if (status !== "downloadable" || !engine.install || !current()) return setup;
    report("Allow Brave to download its speech model, then tap the mic again.");
    return await engine.install(options) ? "Speech model ready. Tap the mic to dictate." : settings;
  } catch {
    return settings;
  }
}

export function problem(error: SpeechRecognitionErrorCode): string {
  if (error === "not-allowed" || error === "service-not-allowed") return "Allow microphone and speech access in your browser to dictate.";
  if (error === "audio-capture") return "Check your microphone and try again.";
  if (error === "no-speech") return "No speech detected. Try again.";
  if (error === "network") return needsLocalSpeech() ? settings : "Couldn’t reach the speech service. Check your connection and try again.";
  if (error === "language-not-supported") return "Your browser doesn’t support dictation in this language.";
  return "Dictation stopped. Tap the mic to try again.";
}
