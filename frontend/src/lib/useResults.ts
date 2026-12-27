import { useCallback, useEffect, useState } from "react";
import type { Results, Segment } from "../types";
import { api, API_URL, token } from "./api";

/** Loads a recording and keeps it fresh over WebSocket, with polling for AI jobs. */
export function useResults(id: string | null) {
  const [data, setData] = useState<Results | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    if (!id) return;
    try {
      setData(await api<Results>(`/api/recordings/${id}/results`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    setData(null);
    reload();
    if (!id) return;
    let socket: WebSocket;
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      socket = new WebSocket(`${API_URL.replace(/^http/, "ws")}/ws/transcription/${id}`);
      socket.onopen = () => socket.send(JSON.stringify({ token: token.get() }));
      socket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === "segment") {
          setData((old) => {
            if (!old) return old;
            const others = old.segments.filter((s: Segment) => s.segment_id !== msg.segment.segment_id);
            return { ...old, segments: [...others, msg.segment].sort((a, b) => a.start - b.start) };
          });
        }
        if (msg.type === "status") reload();
      };
      socket.onclose = (e) => {
        if (!closed && e.code !== 4401) retry = setTimeout(connect, 3000);
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      socket.close();
    };
  }, [id, reload]);

  const working = Object.values(data?.jobs ?? {}).some((j) => j.status === "queued" || j.status === "running");
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(reload, 2500);
    return () => clearInterval(timer);
  }, [working, reload]);

  return { data, error, reload };
}

export function useFetch<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(
    () => api<T>(path).then((d) => { setData(d); setError(""); }).catch((e: Error) => setError(e.message)),
    [path],
  );
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}
