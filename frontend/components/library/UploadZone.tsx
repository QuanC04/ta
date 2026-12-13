"use client";

import { useRef, useState } from "react";

interface UploadItem {
  name: string;
  progress: number;
  error?: string;
  /** Finished, with something to tell (e.g. the file was already in the library). */
  note?: string;
}

const isMp3 = (file: File) => file.type === "audio/mpeg" || /\.mp3$/i.test(file.name);

interface UploadZoneProps {
  /** Shown so the user knows where new tracks go. */
  targetLabel: string;
  /** Resolves with a note to keep showing for this file, or nothing when there is nothing to tell. */
  upload: (file: File, onProgress: (fraction: number) => void) => Promise<string | void>;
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
        const note = await upload(file, (progress) =>
          setUploads((u) => u.map((item) => (item.name === name ? { ...item, progress } : item))),
        );
        setUploads((u) =>
          note ? u.map((item) => (item.name === name ? { ...item, note } : item)) : u.filter((item) => item.name !== name),
        );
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
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed px-6 py-8 text-center ${
          dragging ? "border-accent bg-accent-soft" : "border-line-strong/60 bg-surface/60 hover:bg-surface"
        }`}
      >
        <p className="font-semibold">Kéo thả file MP3 vào đây</p>
        <p className="text-sm text-ink-muted">
          hoặc bấm để chọn file · lưu vào <span className="font-semibold text-ink">{targetLabel}</span>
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
            <li key={u.name} className="rounded-control border border-line bg-surface px-4 py-3 text-sm shadow-soft">
              <div className="flex justify-between gap-4">
                <span className="truncate">{u.name}</span>
                {u.error || u.note ? (
                  <button
                    type="button"
                    className="shrink-0 text-ink-muted hover:underline"
                    onClick={() => setUploads((list) => list.filter((item) => item !== u))}
                  >
                    Đóng
                  </button>
                ) : (
                  <span className="shrink-0 font-semibold tabular-nums text-accent-strong">{Math.round(u.progress * 100)}%</span>
                )}
              </div>
              {u.error ? (
                <p className="mt-1 text-danger-strong">{u.error}</p>
              ) : u.note ? (
                <p className="mt-1 text-ink-muted">{u.note}</p>
              ) : (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken shadow-well">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${u.progress * 100}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
