export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export const token = {
  get: () => localStorage.getItem("mm_token"),
  set: (value: string) => localStorage.setItem("mm_token", value),
  clear: () => localStorage.removeItem("mm_token"),
};

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const current = token.get();
  if (current) headers.Authorization = `Bearer ${current}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Cannot reach the server. Is the backend running?", 0);
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && current) {
      token.clear();
      window.location.assign("/login");
    }
    const detail = Array.isArray(data.detail) ? data.detail.map((d: { msg: string }) => d.msg).join(", ") : data.detail;
    throw new ApiError(detail || `Request failed (${response.status})`, response.status);
  }
  return data as T;
}

export function fmt(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}
