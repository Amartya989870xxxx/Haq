"use client";

import { useRef, useState } from "react";

const MAX_SECONDS = 25; // Saaras accepts up to 30 seconds per request

type Status = "idle" | "starting" | "recording" | "sending" | "answering";
type Result = { transcript: string; languageCode: string | null };
type Answer =
  | { covered: false }
  | { covered: true; owed: string; steps: string[]; complaint: string; source: string };

const EN = {
  said: "You said", owed: "What you're owed", steps: "What to do", complaint: "Ready-to-send complaint",
  copy: "Copy", copied: "Copied", source: "Source",
  uncovered: "I don't have a verified rule for this yet, so I won't guess. For free legal help, call the legal aid helpline 15100.",
};
const TEXT: Record<string, typeof EN> = {
  "bn-IN": {
    said: "আপনি বলেছেন", owed: "আপনার প্রাপ্য", steps: "কী করবেন", complaint: "পাঠানোর জন্য তৈরি অভিযোগ",
    copy: "কপি করুন", copied: "কপি হয়েছে", source: "সূত্র",
    uncovered: "এই বিষয়ে যাচাই করা নিয়ম এখনও আমার কাছে নেই, তাই আমি আন্দাজে বলব না। বিনামূল্যে আইনি সাহায্যের জন্য 15100 নম্বরে ফোন করুন।",
  },
  "hi-IN": {
    said: "आपने कहा", owed: "आपका हक", steps: "क्या करें", complaint: "भेजने के लिए तैयार शिकायत",
    copy: "कॉपी करें", copied: "कॉपी हो गया", source: "स्रोत",
    uncovered: "इस विषय पर जाँचा हुआ नियम अभी मेरे पास नहीं है, इसलिए मैं अंदाज़ा नहीं लगाऊँगा। मुफ़्त कानूनी मदद के लिए 15100 पर कॉल करें।",
  },
};

const LABEL: Record<Status, string> = {
  idle: "Tap to speak",
  starting: "Allow the microphone...",
  recording: "Listening... tap to stop",
  sending: "Writing it down...",
  answering: "Checking the rule...",
};

function languageName(code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code.split("-")[0]) ?? code;
  } catch {
    return code;
  }
}

export default function Home() {
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);

  async function send(audio: Blob) {
    setStatus("sending");
    try {
      const body = new FormData();
      body.append("audio", audio, "question");
      const res = await fetch("/api/transcribe", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (!data.transcript) throw new Error("I didn't catch that. Please try again.");
      setResult(data);

      setStatus("answering");
      const answerRes = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: data.transcript, languageCode: data.languageCode }),
      });
      const answerData = await answerRes.json();
      if (!answerRes.ok) throw new Error(answerData.error);
      setAnswer(answerData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setStatus("idle");
    }
  }

  async function start() {
    setError("");
    setResult(null);
    setAnswer(null);
    setCopied(false);
    setStatus("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Chrome records webm, Safari records mp4. Saaras accepts both.
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const timer = setTimeout(() => rec.stop(), MAX_SECONDS * 1000);
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        void send(new Blob(chunks, { type: rec.mimeType }));
      };
      rec.start();
      recorder.current = rec;
      setStatus("recording");
    } catch {
      setError("Microphone is blocked. Allow it in your browser and try again.");
      setStatus("idle");
    }
  }

  function toggle() {
    if (status === "idle") void start();
    else if (status === "recording" && recorder.current?.state === "recording") {
      recorder.current.stop();
    }
  }

  async function copyComplaint(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setError("Could not copy. Select the text and copy it yourself.");
    }
  }

  const t = TEXT[result?.languageCode ?? ""] ?? EN;
  const recording = status === "recording";

  const busy = status === "starting" || status === "sending" || status === "answering";

  return (
    <main className="min-h-dvh bg-[#f4f1e8] text-[#17261f]">
      <header className="bg-[#0f4a38] px-5 pb-20 pt-8 text-white">
        <div className="mx-auto max-w-2xl">
          <p className="text-2xl font-bold">
            Haq <span className="ml-1 text-lg font-normal text-[#f2c14e]">हक · হক</span>
          </p>
          <h1 className="mt-6 text-4xl font-bold leading-tight sm:text-5xl">Know what you&apos;re owed.</h1>
          <p className="mt-3 text-lg text-[#d5e5dd]">Say what happened, in your own language.</p>
        </div>
      </header>

      <div className="mx-auto -mt-12 max-w-2xl space-y-4 px-5 pb-12">
        <section className="flex items-center gap-5 rounded-2xl bg-white p-5 shadow-sm">
          <button
            type="button"
            onClick={toggle}
            disabled={busy}
            aria-label={recording ? "Stop recording" : "Start recording"}
            className={`flex size-20 shrink-0 items-center justify-center rounded-full transition disabled:opacity-60 ${
              recording ? "bg-[#c0392b] text-white ring-8 ring-[#c0392b]/20" : "bg-[#f2c14e] text-[#17261f]"
            }`}
          >
            {recording ? (
              <span className="size-7 rounded bg-white" />
            ) : (
              <svg viewBox="0 0 24 24" className="size-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v4" />
              </svg>
            )}
          </button>
          <div>
            <p className={`text-xl font-semibold ${busy ? "animate-pulse" : ""}`} aria-live="polite">{LABEL[status]}</p>
            {!result && <p className="mt-1 text-[#51635a]">Try: &ldquo;Amar flight cancel hoye geche, ki pabo?&rdquo;</p>}
          </div>
        </section>

        {error && <p role="alert" className="rounded-xl bg-[#fbe9e7] p-4 text-[#8e2419]">{error}</p>}

        {result && (
          <p className="px-1 text-lg">
            <span className="text-[#51635a]">
              {t.said}{result.languageCode && ` (${languageName(result.languageCode)})`}:
            </span>{" "}
            {result.transcript}
          </p>
        )}

        {answer && !answer.covered && (
          <section className="rounded-2xl bg-white p-6 text-xl leading-relaxed shadow-sm">{t.uncovered}</section>
        )}

        {answer?.covered && (
          <article className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <section className="bg-[#fdf3d7] p-6">
              <h2 className="font-semibold text-[#6b4e00]">{t.owed}</h2>
              <p className="mt-2 text-2xl font-semibold leading-relaxed">{answer.owed}</p>
            </section>
            <section className="p-6">
              <h2 className="text-lg font-bold">{t.steps}</h2>
              <ol className="mt-3 space-y-3">
                {answer.steps.map((step, i) => (
                  <li key={i} className="flex gap-3 text-lg leading-relaxed">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#0f4a38] text-base font-bold text-white">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>
            <section className="border-t border-[#e4dfd0] p-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-bold">{t.complaint}</h2>
                <button type="button" onClick={() => copyComplaint(answer.complaint)} className="shrink-0 rounded-lg bg-[#0f4a38] px-4 py-2 font-semibold text-white">
                  {copied ? t.copied : t.copy}
                </button>
              </div>
              <p className="mt-3 whitespace-pre-wrap leading-relaxed">{answer.complaint}</p>
            </section>
            <footer className="border-t border-[#e4dfd0] px-6 py-4 text-[#51635a]">
              <strong>{t.source}:</strong> {answer.source}
            </footer>
          </article>
        )}
      </div>
    </main>
  );
}
