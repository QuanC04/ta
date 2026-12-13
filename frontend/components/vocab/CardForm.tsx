"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import type { CardFields } from "@/lib/api";
import { Button } from "../ui/Button";
import { fieldClass } from "../ui/field-styles";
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

const input = `w-full ${fieldClass}`;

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
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
          Từ / cụm từ
          <span className="flex items-center gap-1">
            <input
              value={fields.word}
              onChange={set("word")}
              required
              maxLength={200}
              autoFocus={autoFocus}
              className={`${input} text-base font-semibold`}
              placeholder="vd. enquire"
            />
            <SpeakButton text={fields.word} />
          </span>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
          Phiên âm
          <input value={fields.phonetic} onChange={set("phonetic")} maxLength={200} className={input} placeholder="/ɪnˈkwaɪə/" />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
        Nghĩa tiếng Việt
        <input value={fields.meaning} onChange={set("meaning")} maxLength={1000} className={input} placeholder="hỏi thông tin" />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
        Câu ví dụ
        <textarea value={fields.example} onChange={set("example")} maxLength={2000} rows={2} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
        Ghi chú
        <input value={fields.note} onChange={set("note")} maxLength={2000} className={input} placeholder="từ loại, cách dùng, từ đồng nghĩa…" />
      </label>
      {extra}
      {error && <p className="text-sm text-danger-strong">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={busy || !fields.word.trim()}>
          {busy ? "Đang lưu…" : submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Hủy
          </Button>
        )}
      </div>
    </form>
  );
}
