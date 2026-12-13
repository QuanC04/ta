"use client";

import Link from "next/link";
import { useState } from "react";
import { hasClip } from "@/hooks/useClipPlayer";
import { type Card, type CardFields, updateCard } from "@/lib/api";
import { formatPreciseTime } from "@/lib/format";
import { cardStatus } from "@/lib/vocab";
import { CardForm } from "./CardForm";
import { SpeakButton } from "./SpeakButton";

interface CardItemProps {
  card: Card;
  today: string;
  clipPlaying: boolean;
  onToggleClip: (card: Card) => void;
  onChanged: (card: Card) => void;
  onDelete: (card: Card) => void;
}

export function CardItem({ card, today, clipPlaying, onToggleClip, onChanged, onDelete }: CardItemProps) {
  const [editing, setEditing] = useState(false);
  const status = cardStatus(card, today);

  if (editing) {
    return (
      <li className="bg-zinc-50 px-4 py-3 dark:bg-zinc-950">
        <CardForm
          initial={card}
          submitLabel="Lưu"
          autoFocus
          onCancel={() => setEditing(false)}
          onSubmit={async (fields: CardFields) => {
            onChanged(await updateCard(card.id, fields));
            setEditing(false);
          }}
        />
      </li>
    );
  }

  return (
    <li className="group flex gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{card.word}</span>
          <SpeakButton text={card.word} />
          {card.phonetic && <span className="text-sm text-zinc-500">{card.phonetic}</span>}
          <span className={`text-xs ${status.due ? "text-indigo-600 dark:text-indigo-400" : "text-zinc-400"}`}>
            {status.label}
          </span>
        </p>
        {card.meaning && <p className="text-sm">{card.meaning}</p>}
        {card.example && (
          <p className="mt-0.5 text-sm italic text-zinc-600 dark:text-zinc-400">
            “{card.example}” <SpeakButton text={card.example} label="Đọc câu ví dụ" className="not-italic" />
          </p>
        )}
        {card.note && <p className="mt-0.5 text-xs text-zinc-500">{card.note}</p>}
        {hasClip(card) && (
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onToggleClip(card)}
              className="rounded-full border border-zinc-300 px-2 py-0.5 hover:border-indigo-400 dark:border-zinc-700"
            >
              {clipPlaying ? "■ Dừng" : "▶ Câu gốc"}
            </button>
            <Link href={`/listen/${card.trackId}`} className="text-zinc-500 hover:underline">
              mở bài nghe · {formatPreciseTime(card.clipStartSec)}
            </Link>
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-start gap-1 text-sm opacity-60 group-focus-within:opacity-100 group-hover:opacity-100">
        <button type="button" onClick={() => setEditing(true)} className="rounded px-2 py-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          Sửa
        </button>
        <button
          type="button"
          onClick={() => onDelete(card)}
          className="rounded px-2 py-0.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
        >
          Xóa
        </button>
      </div>
    </li>
  );
}
