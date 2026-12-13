/** Calls to the NestJS backend. Base URL comes from NEXT_PUBLIC_API_URL (see .env.example). */

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

export interface Track {
  id: number;
  title: string;
  originalName: string;
  sizeBytes: number;
  durationSec: number | null;
  positionSec: number;
  playbackRate: number;
  createdAt: string;
  lastPlayedAt: string | null;
  audioUrl: string;
}

export interface ProgressUpdate {
  positionSec?: number;
  playbackRate?: number;
  durationSec?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const OFFLINE_MESSAGE = `Không kết nối được backend (${API_URL}). Backend đã chạy chưa?`;

function messageFor(status: number, body: unknown): string {
  if (status === 404) return "Không tìm thấy bài nghe.";
  if (status === 413) return "File quá lớn.";
  if (status === 415) return "File không phải MP3 hợp lệ.";
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === "string") return message;
  if (Array.isArray(message)) return message.join(", ");
  return `Lỗi máy chủ (${status}).`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(messageFor(res.status, body), res.status);
  return body as T;
}

export function audioSrc(track: Pick<Track, "audioUrl">): string {
  return `${API_URL}${track.audioUrl}`;
}

export const listTracks = () => request<Track[]>("/tracks", { cache: "no-store" });

export const getTrack = (id: number) => request<Track>(`/tracks/${id}`, { cache: "no-store" });

export const deleteTrack = (id: number) => request<void>(`/tracks/${id}`, { method: "DELETE" });

export const renameTrack = (id: number, title: string) =>
  request<Track>(`/tracks/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });

/** keepalive lets the request finish while the page is closing. */
export const saveProgress = (id: number, changes: ProgressUpdate, keepalive = false) =>
  request<Track>(`/tracks/${id}/progress`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
    keepalive,
  });

/** Uploads with XMLHttpRequest, which (unlike fetch) reports upload progress. */
export function uploadTrack(file: File, onProgress?: (fraction: number) => void): Promise<Track> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("file", file);

    xhr.open("POST", `${API_URL}/tracks`);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as Track);
      else reject(new ApiError(messageFor(xhr.status, xhr.response), xhr.status));
    };
    xhr.onerror = () => reject(new ApiError(OFFLINE_MESSAGE, 0));
    xhr.send(form);
  });
}
