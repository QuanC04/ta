"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import type { CardFields } from "@/lib/api";
import { SpeakButton } from "./SpeakButton";

const EMPTY: CardFields = { word: "", phonetic: "", meaning: "", example: "", note: "" };

interface CardFormProps {
  initial?: Partial<CardFields>;
  submitLabel: string;
  /** Rejects with a message to show; resolves when saved. */
  onSubmit: (fields: CardFields) => Promise<void>;
  onCancel?: () => void;
  /** Shown above the buttons, e.g. a deck picker. */
  extra?: ReactNode;
  /** Empty the form after a successful save (adding several cards in a row). */
  resetAfterSave?: boolean;
  autoFocus?: boolean;
}

const input =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950";

export function CardForm({ initial, submitLabel, onSubmit, onCancel, extra, resetAfterSave, autoFocus }: CardFormProps) {
  const [fields, setFields] = useState<CardFields>({ ...EMPTY, ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof CardFields) => (e: { target: { value: string } }) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!fields.word.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        word: fields.word.trim(),
        phonetic: fields.phonetic.trim(),
        meaning: fields.meaning.trim(),
        example: fields.example.trim(),
        note: fields.note.trim(),
      });
      if (resetAfterSave) setFields(EMPTY);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Từ / cụm từ
          <span className="flex items-center gap-1">
            <input
              value={fields.word}
              onChange={set("word")}
              required
              maxLength={200}
              autoFocus={autoFocus}
              className={`${input} text-base font-medium`}
              placeholder="vd. enquire"
            />
            <SpeakButton text={fields.word} />
          </span>
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Phiên âm
          <input value={fields.phonetic} onChange={set("phonetic")} maxLength={200} className={input} placeholder="/ɪnˈkwaɪə/" />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-xs text-zinc-500">
        Nghĩa tiếng Việt
        <input value={fields.meaning} onChange={set("meaning")} maxLength={1000} className={input} placeholder="hỏi thông tin" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-500">
        Câu ví dụ
        <textarea value={fields.example} onChange={set("example")} maxLength={2000} rows={2} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-500">
        Ghi chú
        <input value={fields.note} onChange={set("note")} maxLength={2000} className={input} placeholder="từ loại, cách dùng, từ đồng nghĩa…" />
      </label>
      {extra}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy || !fields.word.trim()}
          className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {busy ? "Đang lưu…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800">
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}
