import { useEffect, useRef, useState } from "react";
import type { ErrorKey } from "./i18n";

export const MAX_SECONDS = 25; // Saaras accepts up to 30 seconds per request
const MIN_MS = 700;

export type RecorderState = "idle" | "starting" | "recording";

function micError(err: unknown): ErrorKey {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "micBlocked";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "micMissing";
  if (name === "NotReadableError" || name === "AbortError") return "micBusy";
  return "micFailed";
}

export function useRecorder(onAudio: (audio: Blob) => void, onError: (error: ErrorKey) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);
  const recorder = useRef<MediaRecorder | null>(null);

  // Leaving the page drops the recording and lets go of the microphone. Nothing is sent.
  // Next.js keeps the page that was left, so the button has to be ready again when the person comes back.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      const rec = recorder.current;
      if (rec?.state !== "recording") return;
      rec.onstop = null;
      rec.stop();
      rec.stream.getTracks().forEach((track) => track.stop());
      setState("idle");
    };
  }, []);

  useEffect(() => {
    if (state !== "recording") return;
    const endsAt = Date.now() + MAX_SECONDS * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0 && recorder.current?.state === "recording") recorder.current.stop();
    }, 200);
    return () => clearInterval(timer);
  }, [state]);

  async function start() {
    if (!window.isSecureContext || !navigator.mediaDevices) return onError("micInsecure");
    if (typeof MediaRecorder === "undefined") return onError("micUnsupported");
    setState("starting");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (gone.current) {
        stream.getTracks().forEach((track) => track.stop());
        return setState("idle");
      }
      // Chrome records webm, Safari records mp4. Saaras accepts both.
      const rec = new MediaRecorder(stream);
      const tracks = stream.getTracks();
      const chunks: Blob[] = [];
      const startedAt = Date.now();
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        tracks.forEach((track) => track.stop());
        setState("idle");
        if (Date.now() - startedAt < MIN_MS) onError("tooShort");
        else onAudio(new Blob(chunks, { type: rec.mimeType }));
      };
      rec.start();
      recorder.current = rec;
      setSecondsLeft(MAX_SECONDS);
      setState("recording");
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      setState("idle");
      onError(micError(err));
    }
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  return { state, secondsLeft, start, stop };
}
