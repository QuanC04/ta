"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, deleteTrack, listTracks, type Track, uploadTrack } from "@/lib/api";
import { formatBytes, formatTime } from "@/lib/format";

interface UploadItem {
  name: string;
  progress: number;
  error?: string;
}

const isMp3 = (file: File) => file.type === "audio/mpeg" || /\.mp3$/i.test(file.name);

export function TrackLibrary() {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      setTracks(await listTracks());
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "Có lỗi xảy ra.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    listTracks()
      .then((list) => !cancelled && setTracks(list))
      .catch((e: unknown) => !cancelled && setLoadError(e instanceof ApiError ? e.message : "Có lỗi xảy ra."));
    return () => {
      cancelled = true;
    };
  }, []);

  const upload = async (files: File[]) => {
    for (const file of files) {
      const name = file.name;
      if (!isMp3(file)) {
        setUploads((u) => [...u, { name, progress: 0, error: "Chỉ nhận file .mp3" }]);
        continue;
      }
      setUploads((u) => [...u, { name, progress: 0 }]);
      try {
        await uploadTrack(file, (progress) =>
          setUploads((u) => u.map((item) => (item.name === name ? { ...item, progress } : item))),
        );
        setUploads((u) => u.filter((item) => item.name !== name));
        await refresh();
      } catch (e) {
        const error = e instanceof ApiError ? e.message : "Tải lên thất bại.";
        setUploads((u) => u.map((item) => (item.name === name ? { ...item, error } : item)));
      }
    }
  };

  const remove = async (track: Track) => {
    if (!window.confirm(`Xóa bài "${track.title}"? File MP3 cũng sẽ bị xóa khỏi máy chủ.`)) return;
    try {
      await deleteTrack(track.id);
      setTracks((list) => list?.filter((t) => t.id !== track.id) ?? null);
    } catch (e) {
      window.alert(e instanceof ApiError ? e.message : "Xóa thất bại.");
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload(Array.from(e.dataTransfer.files));
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
          dragging
            ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40"
            : "border-zinc-300 hover:border-indigo-400 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        }`}
      >
        <p className="font-medium">Kéo thả file MP3 vào đây</p>
        <p className="text-sm text-zinc-500">hoặc bấm để chọn file từ máy</p>
        <input
          ref={inputRef}
          type="file"
          accept="audio/mpeg,.mp3"
          multiple
          className="hidden"
          onChange={(e) => {
            void upload(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>

      {uploads.length > 0 && (
        <ul className="flex flex-col gap-2">
          {uploads.map((u) => (
            <li key={u.name} className="rounded-xl border border-zinc-200 px-4 py-3 text-sm dark:border-zinc-800">
              <div className="flex justify-between gap-4">
                <span className="truncate">{u.name}</span>
                {u.error ? (
                  <button
                    type="button"
                    className="shrink-0 text-zinc-500 hover:underline"
                    onClick={() => setUploads((list) => list.filter((item) => item !== u))}
                  >
                    Đóng
                  </button>
                ) : (
                  <span className="shrink-0 tabular-nums text-zinc-500">{Math.round(u.progress * 100)}%</span>
                )}
              </div>
              {u.error ? (
                <p className="mt-1 text-red-600 dark:text-red-400">{u.error}</p>
              ) : (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div className="h-full bg-indigo-600" style={{ width: `${u.progress * 100}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Bài nghe của bạn</h2>
        {loadError && (
          <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {loadError}{" "}
            <button type="button" className="font-medium underline" onClick={() => void refresh()}>
              Thử lại
            </button>
          </div>
        )}
        {!loadError && tracks === null && <p className="text-zinc-500">Đang tải…</p>}
        {tracks?.length === 0 && <p className="text-zinc-500">Chưa có bài nào. Hãy tải lên file MP3 đầu tiên.</p>}
        {tracks && tracks.length > 0 && (
          <ul className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {tracks.map((t) => {
              const done = t.durationSec ? Math.min(1, t.positionSec / t.durationSec) : 0;
              return (
                <li key={t.id} className="flex items-center gap-4 px-4 py-3">
                  <Link href={`/listen/${t.id}`} className="min-w-0 flex-1">
                    <p className="truncate font-medium hover:text-indigo-600 dark:hover:text-indigo-400">{t.title}</p>
                    <p className="text-sm text-zinc-500">
                      {t.durationSec ? formatTime(t.durationSec) : "—"} · {formatBytes(t.sizeBytes)}
                      {t.positionSec > 0 && ` · nghe đến ${formatTime(t.positionSec)}`}
                    </p>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div className="h-full bg-indigo-500" style={{ width: `${done * 100}%` }} />
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void remove(t)}
                    className="shrink-0 rounded-lg px-2 py-1 text-sm text-zinc-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                  >
                    Xóa
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
