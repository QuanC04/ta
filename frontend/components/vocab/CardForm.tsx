"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { useWordLookup } from "@/hooks/useWordLookup";
import type { CardFields, WordInfo } from "@/lib/api";
import { fillFromLookup, joinSynonyms, type LookupField, splitSynonyms } from "@/lib/vocab";
import { Button } from "../ui/Button";
import { fieldClass } from "../ui/field-styles";
import { LookupStatusLine } from "./LookupStatusLine";
import { SpeakButton } from "./SpeakButton";

const EMPTY: CardFields = { word: "", phonetic: "", meaning: "", example: "", note: "", partOfSpeech: "", synonyms: "" };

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
  /**
   * Look the word up by itself (once typed, or at once for the word the form opened with) and
   * fill the empty fields. Without it the "Tra từ điển" button still does.
   */
  autoLookup?: boolean;
  /** The sentence the word came from, so the lookup picks the meaning used there. */
  lookupContext?: string;
}

interface FormState {
  fields: CardFields;
  /** What lookups put in each field, so the next lookup may replace it (but not the user's text). */
  auto: Partial<Record<LookupField, string>>;
}

const input = `w-full ${fieldClass}`;
const label = "flex flex-col gap-1 text-xs font-semibold text-ink-muted";

export function CardForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  extra,
  resetAfterSave,
  autoFocus,
  autoLookup = false,
  lookupContext,
}: CardFormProps) {
  const [form, setForm] = useState<FormState>({ fields: { ...EMPTY, ...initial }, auto: {} });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { fields } = form;
  const set = (key: keyof CardFields) => (e: { target: { value: string } }) =>
    setForm((s) => ({ ...s, fields: { ...s.fields, [key]: e.target.value } }));

  const lookup = useWordLookup(fields.word, {
    auto: autoLookup,
    context: lookupContext,
    immediateWord: autoLookup ? initial?.word : undefined,
    onFound: (info: WordInfo) => setForm((s) => fillFromLookup(s.fields, info, s.auto)),
  });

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
        partOfSpeech: fields.partOfSpeech.trim(),
        synonyms: joinSynonyms(splitSynonyms(fields.synonyms)),
      });
      if (resetAfterSave) setForm({ fields: EMPTY, auto: {} });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
        <label className={label}>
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
        <label className={label}>
          Phiên âm
          <input value={fields.phonetic} onChange={set("phonetic")} maxLength={200} className={input} placeholder="/ɪnˈkwaɪə/" />
        </label>
      </div>
      <LookupStatusLine
        status={lookup.status}
        info={lookup.info}
        message={lookup.message}
        canLookup={lookup.canLookup}
        onLookup={lookup.lookupNow}
      />
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
        <label className={label}>
          Nghĩa tiếng Việt
          <input value={fields.meaning} onChange={set("meaning")} maxLength={1000} className={input} placeholder="hỏi thông tin" />
        </label>
        <label className={label}>
          Từ loại
          <input
            value={fields.partOfSpeech}
            onChange={set("partOfSpeech")}
            maxLength={100}
            className={input}
            placeholder="verb, phrasal verb…"
          />
        </label>
      </div>
      <label className={label}>
        Câu ví dụ
        <textarea value={fields.example} onChange={set("example")} maxLength={2000} rows={2} className={input} />
      </label>
      <label className={label}>
        Từ đồng nghĩa
        <input
          value={fields.synonyms}
          onChange={set("synonyms")}
          maxLength={500}
          className={input}
          placeholder="ask, inquire (cách nhau bằng dấu phẩy)"
        />
      </label>
      <label className={label}>
        Ghi chú
        <input value={fields.note} onChange={set("note")} maxLength={2000} className={input} placeholder="cách dùng, mẹo nhớ…" />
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
