"use client";

import { type FormEvent, useState } from "react";
import type { ReviewQueueCard } from "@/lib/api";
import { clozeOf } from "@/lib/vocab";
import { Button } from "../ui/Button";
import { fieldClass } from "../ui/field-styles";

interface EarPromptProps {
  card: ReviewQueueCard;
  /** Whether the card plays its sentence from the track (else the browser reads the word). */
  hasClip: boolean;
  playing: boolean;
  onListen: () => void;
  onAnswer: (typed: string) => void;
  onGiveUp: () => void;
}

/**
 * The front of a card reviewed by ear: hear the sentence it was saved from (or the word, read by
 * the browser), see the sentence with the word blanked out when the example has it, type the word.
 */
export function EarPrompt({ card, hasClip, playing, onListen, onAnswer, onGiveUp }: EarPromptProps) {
  const [typed, setTyped] = useState("");
  const cloze = card.example ? clozeOf(card.example, card.word) : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (typed.trim()) onAnswer(typed);
  };

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <p className="text-sm text-ink-muted">
        {hasClip ? "Nghe câu gốc rồi gõ từ còn thiếu" : "Nghe máy đọc rồi gõ lại từ"}
      </p>
      <Button size="lg" pill onClick={onListen}>
        {playing ? "■ Dừng" : hasClip ? "▶ Nghe câu gốc (C)" : "🔊 Nghe từ (S)"}
      </Button>
      {cloze && <p className="max-w-xl text-lg leading-relaxed text-ink-muted italic">“{cloze}”</p>}
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-2">
        <input
          autoFocus
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.shiftKey) {
              e.preventDefault();
              onListen();
            }
          }}
          aria-label="Gõ từ vừa nghe"
          placeholder="Gõ từ vừa nghe… (Enter: kiểm tra · Shift+Enter: nghe lại)"
          // A phone keyboard must not fix spelling or suggest words: that would type the answer.
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          className={`${fieldClass} py-2 text-center text-lg`}
        />
        <div className="flex justify-center gap-2">
          <Button type="submit" variant="primary" disabled={!typed.trim()}>
            Kiểm tra
          </Button>
          <Button variant="ghost" onClick={onGiveUp}>
            Không nghe ra
          </Button>
        </div>
      </form>
    </div>
  );
}
