"use client";

import { useEffect, useRef, useState } from "react";
import type { Bookmark } from "@/lib/api";
import { formatPreciseTime } from "@/lib/format";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { inlineFieldClass } from "../ui/field-styles";
import { Kbd } from "../ui/Kbd";
import { touchTarget } from "../ui/touch-styles";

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
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-ink">
          Bookmark & ghi chú {bookmarks.length > 0 && <span className="font-normal text-ink-muted">({bookmarks.length})</span>}
        </h3>
        <span className="font-mono text-xs text-ink-muted">N  ,  .</span>
      </div>

      <Button size="sm" onClick={onAdd} className="mb-3">
        <span className="text-mark" aria-hidden>
          ●
        </span>
        Đánh dấu tại <span className="font-mono tabular-nums">{formatPreciseTime(currentTime)}</span>
      </Button>

      {error && <p className="mb-2 text-sm text-danger-strong">{error}</p>}

      {bookmarks.length === 0 ? (
        <p className="text-sm text-ink-muted">
          Chưa có bookmark. Bấm <Kbd>N</Kbd> khi nghe đến chỗ khó hoặc từ mới để đánh dấu và ghi chú.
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
    </Card>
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
      className={`flex items-center gap-2 rounded-control px-2 py-1 ${active ? "bg-mark-soft" : ""}`}
    >
      <button
        type="button"
        onClick={() => onSeek(bookmark.timeSec)}
        title="Nghe từ đây"
        className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-sm font-semibold tabular-nums ${touchTarget} ${active ? "bg-mark text-surface" : "bg-sunken text-ink hover:bg-mark-soft"}`}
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
        className={`min-w-0 flex-1 ${inlineFieldClass}`}
      />
      <button
        type="button"
        onClick={() => onRemove(bookmark.id)}
        aria-label="Xóa bookmark"
        title="Xóa bookmark"
        className={`shrink-0 rounded-full px-2 text-ink-muted hover:bg-danger-soft hover:text-danger-ink ${touchTarget}`}
      >
        ×
      </button>
    </li>
  );
}
