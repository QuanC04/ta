"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useMemo, useState } from "react";
import { useClipPlayer } from "@/hooks/useClipPlayer";
import {
  ApiError,
  type Card,
  createCard,
  type Deck,
  deckExportUrl,
  deleteCard,
  deleteDeck,
  getDeck,
  importDeckCsv,
  listDeckCards,
  listTracks,
  localDay,
  type Track,
  updateDeck,
} from "@/lib/api";
import { MAX_CSV_BYTES } from "@/lib/vocab";
import { CardForm } from "./CardForm";
import { CardItem } from "./CardItem";

const button =
  "rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:border-indigo-400 dark:border-zinc-700";

export function DeckView({ deckId }: { deckId: number }) {
  const router = useRouter();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [version, setVersion] = useState(0);
  const clip = useClipPlayer();
  const today = localDay();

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
    setMessage(null);
    if (file.size > MAX_CSV_BYTES) {
      setMessage("File quá lớn (tối đa khoảng 1 MB).");
      return;
    }
    try {
      const result = await importDeckCsv(deckId, await file.text());
      const parts = [`Đã thêm ${result.added} thẻ`];
      if (result.duplicates) parts.push(`bỏ qua ${result.duplicates} từ đã có`);
      if (result.invalid) parts.push(`${result.invalid} dòng lỗi (thiếu từ hoặc quá dài)`);
      setMessage(`${parts.join(", ")}.`);
      refresh();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : "Không nhập được file.");
    }
  };

  const remove = async (card: Card) => {
    if (!window.confirm(`Xóa thẻ "${card.word}"?`)) return;
    try {
      await deleteCard(card.id);
      setCards((list) => list.filter((c) => c.id !== card.id));
      refresh();
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : "Không xóa được thẻ.");
    }
  };

  const removeDeck = async () => {
    if (!deck || !window.confirm(`Xóa bộ thẻ "${deck.name}" và ${deck.cardCount} thẻ trong đó? Không hoàn tác được.`)) return;
    try {
      await deleteDeck(deckId);
      router.push("/vocab");
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : "Không xóa được bộ thẻ.");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Link href="/vocab" className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
        ← Các bộ thẻ
      </Link>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
      {!deck && !error && <p className="text-zinc-500">Đang tải…</p>}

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
                <h1 className="text-2xl font-semibold tracking-tight">{deck.name}</h1>
                <button type="button" onClick={() => setRenaming(true)} className="text-sm text-zinc-500 hover:underline">
                  Sửa
                </button>
                <p className="w-full text-sm text-zinc-500">
                  {deck.cardCount} thẻ · {deck.dueCount} cần ôn · {deck.newCount} mới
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
                <Link
                  href={`/vocab/${deckId}/review`}
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
                >
                  Ôn bộ này
                </Link>
              )}
              <label className={`${button} cursor-pointer`}>
                Nhập CSV
                <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={importCsv} className="sr-only" />
              </label>
              {deck.cardCount > 0 && (
                <a href={deckExportUrl(deckId)} className={button}>
                  Xuất CSV
                </a>
              )}
              <button type="button" onClick={removeDeck} className={`${button} text-red-600 dark:text-red-400`}>
                Xóa bộ thẻ
              </button>
            </div>
            {message && <p className="text-sm text-zinc-600 dark:text-zinc-400">{message}</p>}
          </header>

          <details
            open={cards.length === 0}
            className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <summary className="cursor-pointer text-sm font-semibold">+ Thêm thẻ</summary>
            <div className="mt-3">
              <CardForm
                submitLabel="Thêm thẻ"
                resetAfterSave
                onSubmit={async (fields) => {
                  const card = await createCard({ deckId, ...fields });
                  setCards((list) => [card, ...list]);
                  refresh();
                }}
              />
            </div>
          </details>

          {cards.length > 0 && (
            <section className="flex flex-col gap-2">
              {cards.length > 8 && (
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm từ hoặc nghĩa…"
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              )}
              <ul className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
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
                {shown.length === 0 && <li className="px-4 py-3 text-sm text-zinc-500">Không có thẻ nào khớp.</li>}
              </ul>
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

  const save = async () => {
    if (!name.trim()) return;
    try {
      await updateDeck(deck.id, { name: name.trim(), trackId: trackId ? Number(trackId) : null });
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
          className="min-w-48 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-lg font-semibold outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <select
          value={trackId}
          onChange={(e) => setTrackId(e.target.value)}
          aria-label="Gắn với bài nghe"
          className="max-w-60 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        >
          <option value="">Không gắn bài nghe</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              Bài: {t.title}
            </option>
          ))}
        </select>
        <button type="button" onClick={save} className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm text-white hover:bg-indigo-500">
          Lưu
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800">
          Hủy
        </button>
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
