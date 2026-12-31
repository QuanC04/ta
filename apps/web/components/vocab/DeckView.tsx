"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useMemo, useState } from "react";
import { useClipPlayer } from "@/hooks/useClipPlayer";
import { useToast } from "@/hooks/useToast";
import {
  ApiError,
  type Card,
  createCard,
  type Deck,
  deleteCard,
  deleteDeck,
  exportDeck,
  getDeck,
  importDeckCsv,
  listDeckCards,
  listTracks,
  localDay,
  type Track,
  updateDeck,
} from "@/lib/api";
import { MAX_CSV_BYTES } from "@/lib/vocab";
import { BackLink } from "../ui/BackLink";
import { Button } from "../ui/Button";
import { buttonClass } from "../ui/button-styles";
import { ButtonLink } from "../ui/ButtonLink";
import { Card as Panel } from "../ui/Card";
import { cardClass } from "../ui/card-styles";
import { fieldClass } from "../ui/field-styles";
import { Notice } from "../ui/Notice";
import { CardForm } from "./CardForm";
import { DeckAutoFill } from "./DeckAutoFill";
import { CardItem } from "./CardItem";

const button = buttonClass({ size: "sm" });

export function DeckView({ deckId }: { deckId: number }) {
  const router = useRouter();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [version, setVersion] = useState(0);
  const clip = useClipPlayer();
  const toast = useToast();
  const today = localDay();

  /** Saves the deck as a CSV file (fetched with the token, so a locked backend lets it through). */
  const downloadCsv = async () => {
    try {
      const { blob, fileName } = await exportDeck(deckId, deck?.name ?? "deck");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toast.error(e instanceof ApiError ? `Không xuất được CSV: ${e.message}` : "Không xuất được CSV.");
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDeck(deckId), listDeckCards(deckId), listTracks()]).then(
      ([d, c, t]) => {
        if (cancelled) return;
        setDeck(d);
        setCards(c);
        setTracks(t);
      },
      (e: unknown) => !cancelled && setError(e instanceof ApiError ? e.message : "Có lỗi xảy ra."),
    );
    return () => {
      cancelled = true;
    };
  }, [deckId, version]);

  const refresh = () => setVersion((v) => v + 1);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter((c) => c.word.toLowerCase().includes(q) || c.meaning.toLowerCase().includes(q));
  }, [cards, query]);

  const importCsv = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // the same file can be picked again
    if (!file) return;
    if (file.size > MAX_CSV_BYTES) {
      toast.error("File quá lớn (tối đa khoảng 1 MB).");
      return;
    }
    try {
      const result = await importDeckCsv(deckId, await file.text());
      const parts = [`Đã thêm ${result.added} thẻ`];
      if (result.duplicates) parts.push(`bỏ qua ${result.duplicates} từ đã có`);
      if (result.invalid) parts.push(`${result.invalid} dòng lỗi (thiếu từ hoặc quá dài)`);
      (result.added > 0 ? toast.success : toast.info)(`${parts.join(", ")}.`);
      refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Không nhập được file.");
    }
  };

  const remove = async (card: Card) => {
    if (!window.confirm(`Xóa thẻ "${card.word}"?`)) return;
    try {
      await deleteCard(card.id);
      setCards((list) => list.filter((c) => c.id !== card.id));
      toast.success(`Đã xóa thẻ "${card.word}"`);
      refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Không xóa được thẻ.");
    }
  };

  const removeDeck = async () => {
    if (!deck || !window.confirm(`Xóa bộ thẻ "${deck.name}" và ${deck.cardCount} thẻ trong đó? Không hoàn tác được.`)) return;
    try {
      await deleteDeck(deckId);
      toast.success(`Đã xóa bộ thẻ "${deck.name}"`);
      router.push("/vocab");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Không xóa được bộ thẻ.");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/vocab">Các bộ thẻ</BackLink>
      {error && <Notice>{error}</Notice>}
      {!deck && !error && <p className="text-ink-muted">Đang tải…</p>}

      {deck && (
        <>
          <header className="flex flex-col gap-3">
            {renaming ? (
              <DeckSettings
                deck={deck}
                tracks={tracks}
                onCancel={() => setRenaming(false)}
                onSaved={() => {
                  setRenaming(false);
                  refresh();
                }}
              />
            ) : (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1 className="text-3xl font-semibold tracking-tight">{deck.name}</h1>
                <Button variant="ghost" size="xs" onClick={() => setRenaming(true)}>
                  Sửa
                </Button>
                <p className="w-full text-sm text-ink-muted">
                  {deck.cardCount} thẻ ·{" "}
                  <span className={deck.dueCount > 0 ? "font-semibold text-accent-strong" : undefined}>{deck.dueCount} cần ôn</span> ·{" "}
                  <span className={deck.newCount > 0 ? "font-semibold text-success-strong" : undefined}>{deck.newCount} mới</span>
                  {deck.trackTitle && (
                    <>
                      {" · bài "}
                      <Link href={`/listen/${deck.trackId}`} className="hover:underline">
                        {deck.trackTitle}
                      </Link>
                    </>
                  )}
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {deck.dueCount + deck.newCount > 0 && (
                <ButtonLink href={`/vocab/${deckId}/review`} variant="primary" size="sm">
                  Ôn bộ này
                </ButtonLink>
              )}
              <label className={`${button} cursor-pointer`}>
                Nhập CSV
                <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={importCsv} className="sr-only" />
              </label>
              {deck.cardCount > 0 && (
                <Button size="sm" onClick={() => void downloadCsv()}>
                  Xuất CSV
                </Button>
              )}
              <Button variant="danger" size="sm" onClick={removeDeck}>
                Xóa bộ thẻ
              </Button>
            </div>
          </header>

          <details
            open={cards.length === 0}
            className={cardClass()}
          >
            <summary className="cursor-pointer text-sm font-semibold">+ Thêm thẻ</summary>
            <div className="mt-3">
              <CardForm
                submitLabel="Thêm thẻ"
                resetAfterSave
                autoLookup
                onSubmit={async (fields) => {
                  const card = await createCard({ deckId, ...fields });
                  setCards((list) => [card, ...list]);
                  toast.success(`Đã thêm thẻ "${card.word}"`);
                  refresh();
                }}
              />
            </div>
          </details>

          {cards.length > 0 && (
            <section className="flex flex-col gap-2">
              <DeckAutoFill
                cards={cards}
                onChanged={(updated) => setCards((list) => list.map((c) => (c.id === updated.id ? updated : c)))}
              />
              {cards.length > 8 && (
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm từ hoặc nghĩa…"
                  className={fieldClass}
                />
              )}
              <Panel as="div" padding="none" className="overflow-hidden">
              <ul className="divide-y divide-line">
                {shown.map((card) => (
                  <CardItem
                    key={card.id}
                    card={card}
                    today={today}
                    clipPlaying={clip.playingId === card.id}
                    onToggleClip={clip.toggle}
                    onChanged={(updated) => setCards((list) => list.map((c) => (c.id === updated.id ? updated : c)))}
                    onDelete={remove}
                  />
                ))}
                {shown.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">Không có thẻ nào khớp.</li>}
              </ul>
              </Panel>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function DeckSettings({
  deck,
  tracks,
  onCancel,
  onSaved,
}: {
  deck: Deck;
  tracks: Track[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(deck.name);
  const [trackId, setTrackId] = useState(deck.trackId === null ? "" : String(deck.trackId));
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const save = async () => {
    if (!name.trim()) return;
    try {
      await updateDeck(deck.id, { name: name.trim(), trackId: trackId ? Number(trackId) : null });
      toast.success(`Đã lưu bộ thẻ "${name.trim()}"`);
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Không lưu được.");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void save()}
          maxLength={100}
          autoFocus
          aria-label="Tên bộ thẻ"
          className={`min-w-48 flex-1 ${fieldClass} text-lg font-semibold`}
        />
        <select
          value={trackId}
          onChange={(e) => setTrackId(e.target.value)}
          aria-label="Gắn với bài nghe"
          className={`max-w-60 ${fieldClass}`}
        >
          <option value="">Không gắn bài nghe</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              Bài: {t.title}
            </option>
          ))}
        </select>
        <Button variant="primary" onClick={save}>
          Lưu
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Hủy
        </Button>
      </div>
      {error && <p className="text-sm text-danger-strong">{error}</p>}
    </div>
  );
}
