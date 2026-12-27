/* In-page capture using Chrome's "share tab audio" picker. Lives above the router so
   recording continues while you move between pages. */
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from "react";
import type { Recording } from "../types";
import { api, ApiError } from "./api";

const CHUNK_MS = 15000;

export interface StartOptions {
  title: string; recording_type: "meeting" | "video"; source_platform: string; language: string;
  source_url?: string; useMic: boolean;
}
interface RecorderState {
  recordingId: string | null; lastId: string | null; seconds: number; note: string; busy: boolean;
  analyser: AnalyserNode | null; start: (o: StartOptions) => Promise<void>; stop: () => Promise<void>;
}

const Context = createContext<RecorderState>(null!);
export const useRecorder = () => useContext(Context);

type Item = { id: string; seq?: number; startMs?: number; blob?: Blob };

export function RecorderProvider({ children }: { children: ReactNode }) {
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [lastId, setLastId] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const session = useRef<{ stop: () => Promise<void> } | null>(null);
  const queue = useRef<Item[]>([]);
  const draining = useRef(false);

  async function drain() {
    if (draining.current) return;
    draining.current = true;
    let delay = 1000;
    while (queue.current.length) {
      const item = queue.current[0];
      try {
        if (item.blob) {
          const form = new FormData();
          form.append("recording_id", item.id);
          form.append("seq", String(item.seq));
          form.append("start_ms", String(item.startMs));
          form.append("file", item.blob, `${item.seq}.webm`);
          await api("/api/audio/upload", "POST", form);
        } else {
          await api("/api/recordings/stop", "POST", { recording_id: item.id });
        }
        queue.current.shift();
        setNote("");
        delay = 1000;
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        if (status && status < 500 && status !== 429) {
          queue.current.shift();
          setNote((error as Error).message);
        } else {
          setNote("Connection problem. Audio is kept in this tab and will be retried.");
          await new Promise((r) => setTimeout(r, delay));
          delay = Math.min(delay * 2, 30000);
        }
      }
    }
    draining.current = false;
  }

  async function start({ useMic, ...options }: StartOptions) {
    if (session.current || busy) return;
    setBusy(true);
    setNote("");
    let display: MediaStream | null = null;
    let mic: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("Use Chrome or Edge on a computer to record.");
      display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (!display.getAudioTracks().length) {
        throw new Error('No audio was shared. Choose a browser tab and turn on "Also share tab audio".');
      }
      if (useMic) {
        mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
        if (!mic) setNote("Microphone not allowed. Recording tab audio only.");
      }
      const rec = await api<Recording>("/api/recordings/start", "POST", { ...options, consent: true });
      const context = new AudioContext();
      const output = context.createMediaStreamDestination();
      const meter = context.createAnalyser();
      meter.fftSize = 512;
      for (const stream of [display, mic]) {
        if (!stream) continue;
        const source = context.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
        source.connect(output);
        source.connect(meter);
      }
      const startedAt = Date.now();
      let seq = 0;
      let current: MediaRecorder | null = null;
      let finished: Promise<void> = Promise.resolve();
      const rotate = () => {
        const previous = current;
        const recorder = new MediaRecorder(output.stream, { mimeType: "audio/webm;codecs=opus" });
        const index = seq++;
        const startMs = Date.now() - startedAt;
        recorder.ondataavailable = (e) => {
          if (e.data.size) queue.current.push({ id: rec.recording_id, seq: index, startMs, blob: e.data });
        };
        finished = new Promise((resolve) => (recorder.onstop = () => { resolve(); drain(); }));
        recorder.start();
        current = recorder;
        previous?.stop();
      };
      rotate();
      const rotation = setInterval(rotate, CHUNK_MS);
      const clock = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 500);
      const streams = [display, mic];
      const stop = async () => {
        if (!session.current) return;
        session.current = null;
        clearInterval(rotation);
        clearInterval(clock);
        current?.stop();
        await finished;
        streams.forEach((s) => s?.getTracks().forEach((t) => t.stop()));
        await context.close();
        queue.current.push({ id: rec.recording_id });
        setRecordingId(null);
        setAnalyser(null);
        drain();
      };
      session.current = { stop };
      display.getTracks().forEach((t) => (t.onended = () => void stop()));
      setSeconds(0);
      setAnalyser(meter);
      setRecordingId(rec.recording_id);
      setLastId(rec.recording_id);
    } catch (error) {
      display?.getTracks().forEach((t) => t.stop());
      mic?.getTracks().forEach((t) => t.stop());
      const e = error as Error;
      setNote(e.name === "NotAllowedError" ? "Screen or tab sharing was cancelled." : e.message);
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    await session.current?.stop();
  }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (session.current || queue.current.length) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return (
    <Context.Provider value={{ recordingId, lastId, seconds, note, busy, analyser, start, stop }}>{children}</Context.Provider>
  );
}
