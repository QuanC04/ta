"use client";

import Link from "next/link";
import { useState } from "react";
import { hasClip } from "@/hooks/useClipPlayer";
import { useToast } from "@/hooks/useToast";
import { type Card, type CardFields, updateCard } from "@/lib/api";
import { formatPreciseTime } from "@/lib/format";
import { cardStatus } from "@/lib/vocab";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { touchShown, touchTarget } from "../ui/touch-styles";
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
  const toast = useToast();
  const status = cardStatus(card, today);

  if (editing) {
    return (
      <li className="bg-sunken px-4 py-3 shadow-well">
        <CardForm
          initial={card}
          submitLabel="Lưu"
          autoFocus
          onCancel={() => setEditing(false)}
          onSubmit={async (fields: CardFields) => {
            const updated = await updateCard(card.id, fields);
            onChanged(updated);
            toast.success(`Đã lưu thẻ "${updated.word}"`);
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
          {card.phonetic && <span className="text-sm text-ink-muted">{card.phonetic}</span>}
          {card.partOfSpeech && <Badge>{card.partOfSpeech}</Badge>}
          {status.due ? (
            <Badge tone={card.dueDay === null ? "success" : "accent"}>{status.label}</Badge>
          ) : (
            <span className="text-xs text-ink-faint">{status.label}</span>
          )}
        </p>
        {card.meaning && <p className="text-sm">{card.meaning}</p>}
        {card.example && (
          <p className="mt-0.5 text-sm italic text-ink-muted">
            “{card.example}” <SpeakButton text={card.example} label="Đọc câu ví dụ" className="not-italic" />
          </p>
        )}
        {card.synonyms && (
          <p className="mt-0.5 text-xs text-ink-muted">
            <span title="Từ đồng nghĩa">≈</span> {card.synonyms}
          </p>
        )}
        {card.note && <p className="mt-0.5 text-xs text-ink-muted">{card.note}</p>}
        {hasClip(card) && (
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onToggleClip(card)}
              className={`rounded-full border border-line bg-surface px-2 py-0.5 font-semibold hover:bg-sunken ${touchTarget}`}
            >
              {clipPlaying ? "■ Dừng" : "▶ Câu gốc"}
            </button>
            <Link href={`/listen/${card.trackId}`} className="text-ink-muted hover:text-ink hover:underline">
              mở bài nghe · {formatPreciseTime(card.clipStartSec)}
            </Link>
          </p>
        )}
      </div>
      <div className={`flex shrink-0 items-start gap-1 opacity-70 group-focus-within:opacity-100 group-hover:opacity-100 ${touchShown}`}>
        <Button variant="ghost" size="xs" onClick={() => setEditing(true)}>
          Sửa
        </Button>
        <Button variant="danger" size="xs" onClick={() => onDelete(card)}>
          Xóa
        </Button>
      </div>
    </li>
  );
}
