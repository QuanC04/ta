"use client";

import { useRef, useState } from "react";

interface UploadItem {
  name: string;
  progress: number;
  error?: string;
}

const isMp3 = (file: File) => file.type === "audio/mpeg" || /\.mp3$/i.test(file.name);

interface UploadZoneProps {
  /** Shown so the user knows where new tracks go. */
  targetLabel: string;
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<void>;
}

/** Drag-and-drop / file picker with one progress row per file. */
export function UploadZone({ targetLabel, upload }: UploadZoneProps) {
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const start = async (files: File[]) => {
    for (const file of files) {
      const name = file.name;
      if (!isMp3(file)) {
        setUploads((u) => [...u, { name, progress: 0, error: "Chỉ nhận file .mp3" }]);
        continue;
      }
      setUploads((u) => [...u, { name, progress: 0 }]);
      try {
        await upload(file, (progress) =>
          setUploads((u) => u.map((item) => (item.name === name ? { ...item, progress } : item))),
        );
        setUploads((u) => u.filter((item) => item.name !== name));
      } catch (e) {
        const error = e instanceof Error ? e.message : "Tải lên thất bại.";
        setUploads((u) => u.map((item) => (item.name === name ? { ...item, error } : item)));
      }
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void start(Array.from(e.dataTransfer.files));
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
          dragging
            ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40"
            : "border-zinc-300 hover:border-indigo-400 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        }`}
      >
        <p className="font-medium">Kéo thả file MP3 vào đây</p>
        <p className="text-sm text-zinc-500">
          hoặc bấm để chọn file · lưu vào <span className="font-medium text-zinc-700 dark:text-zinc-300">{targetLabel}</span>
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="audio/mpeg,.mp3"
          multiple
          className="hidden"
          onChange={(e) => {
            void start(Array.from(e.target.files ?? []));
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
    </div>
  );
}
