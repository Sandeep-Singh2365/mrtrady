import { useState } from "react";
import { Mic } from "lucide-react";
import { toast } from "@/lib/toast";

type SpeechRec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void };

/** On-device voice typing (browser speech recognition, Australian English). Appends what was said. */
export function MicButton({ onText, label = "Speak" }: { onText: (t: string) => void; label?: string }) {
  const [on, setOn] = useState(false);
  function start() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!SR) { toast.error("Voice typing isn't supported in this browser — use your keyboard's mic button"); return; }
    const rec = new SR(); rec.lang = "en-AU"; rec.interimResults = false; rec.continuous = false;
    rec.onresult = (e) => onText(Array.from(e.results).map((r) => r[0]?.transcript ?? "").join(" "));
    rec.onend = () => setOn(false);
    setOn(true); rec.start();
  }
  return <button type="button" onClick={start} disabled={on} className="inline-flex h-9 items-center gap-1 rounded-md border px-3 text-sm hover:bg-accent disabled:opacity-60"><Mic className="h-4 w-4" />{on ? "Listening…" : label}</button>;
}
