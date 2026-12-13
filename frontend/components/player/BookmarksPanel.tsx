"use client";

import { useEffect, useRef, useState } from "react";
import type { Bookmark } from "@/lib/api";
import { formatPreciseTime } from "@/lib/format";

interface BookmarksPanelProps {
  bookmarks: Bookmark[];
  error: string | null;
  currentTime: number;
  /** Id of a just-added bookmark whose note field should take focus. */
  focusId: number | null;
  onAdd: () => void;
  onSeek: (time: number) => void;
  onNote: (id: number, note: string) => void;
  onRemove: (id: number) => void;
}

export function BookmarksPanel(props: BookmarksPanelProps) {
  const { bookmarks, error, currentTime, focusId, onAdd, onSeek, onNote, onRemove } = props;

  // The bookmark being played: the last one at or before the current time.
  let activeId: number | null = null;
  for (const b of bookmarks) if (b.timeSec <= currentTime + 0.05) activeId = b.id;

  return (
    <section className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Bookmark & ghi chú {bookmarks.length > 0 && <span className="text-zinc-400">({bookmarks.length})</span>}
        </h3>
        <span className="font-mono text-xs text-zinc-400">N  ,  .</span>
      </div>

      <button
        type="button"
        onClick={onAdd}
        className="mb-3 rounded-lg border border-zinc-200 px-2.5 py-1 text-sm text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
      >
        + Đánh dấu tại {formatPreciseTime(currentTime)}
      </button>

      {error && <p className="mb-2 text-sm text-red-600 dark:text-red-400">{error}</p>}

      {bookmarks.length === 0 ? (
        <p className="text-sm text-zinc-500">
          Chưa có bookmark. Bấm <kbd className="rounded border px-1 font-mono text-xs">N</kbd> khi nghe đến chỗ khó hoặc
          từ mới để đánh dấu và ghi chú.
        </p>
      ) : (
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {bookmarks.map((b) => (
            <BookmarkRow
              key={b.id}
              bookmark={b}
              active={b.id === activeId}
              autoFocus={b.id === focusId}
              onSeek={onSeek}
              onNote={onNote}
              onRemove={onRemove}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function BookmarkRow({
  bookmark,
  active,
  autoFocus,
  onSeek,
  onNote,
  onRemove,
}: {
  bookmark: Bookmark;
  active: boolean;
  autoFocus: boolean;
  onSeek: (time: number) => void;
  onNote: (id: number, note: string) => void;
  onRemove: (id: number) => void;
}) {
  const [note, setNote] = useState(bookmark.note);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const save = () => {
    if (note.trim() !== bookmark.note) onNote(bookmark.id, note.trim());
  };

  return (
    <li
      className={`flex items-center gap-2 rounded-lg px-2 py-1 ${active ? "bg-indigo-50 dark:bg-indigo-950/40" : ""}`}
    >
      <button
        type="button"
        onClick={() => onSeek(bookmark.timeSec)}
        title="Nghe từ đây"
        className="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-sm tabular-nums text-indigo-700 hover:bg-indigo-100 dark:bg-zinc-800 dark:text-indigo-300 dark:hover:bg-indigo-900/50"
      >
        {formatPreciseTime(bookmark.timeSec)}
      </button>
      <input
        ref={inputRef}
        value={note}
        maxLength={2000}
        placeholder="Ghi chú (từ mới, câu khó…)"
        onChange={(e) => setNote(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); // back to the shortcuts
        }}
        aria-label={`Ghi chú tại ${formatPreciseTime(bookmark.timeSec)}`}
        className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-0.5 text-sm hover:border-zinc-200 focus:border-indigo-400 focus:outline-none dark:hover:border-zinc-700"
      />
      <button
        type="button"
        onClick={() => onRemove(bookmark.id)}
        aria-label="Xóa bookmark"
        title="Xóa bookmark"
        className="shrink-0 rounded px-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
      >
        ×
      </button>
    </li>
  );
}
