"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { ApiError, createDeck, type Deck, listDecks, listTracks, type Track } from "@/lib/api";
import { waitingLabel } from "@/lib/vocab";

export function DeckList() {
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [trackId, setTrackId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listDecks(), listTracks()]).then(
      ([d, t]) => {
        if (cancelled) return;
        setDecks(d);
        setTracks(t);
      },
      (e: unknown) => !cancelled && setError(e instanceof ApiError ? e.message : "Có lỗi xảy ra."),
    );
    return () => {
      cancelled = true;
    };
  }, [version]);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setFormError(null);
    try {
      await createDeck(name.trim(), trackId ? Number(trackId) : null);
      setName("");
      setTrackId("");
      setVersion((v) => v + 1);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "Không tạo được bộ thẻ.");
    }
  };

  const due = decks?.reduce((sum, d) => sum + d.dueCount, 0) ?? 0;
  const fresh = decks?.reduce((sum, d) => sum + d.newCount, 0) ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/" className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
        ← Thư viện bài nghe
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Từ vựng</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Thẻ ghi nhớ, ôn tập ngắt quãng: từ nào nhớ tốt thì lâu mới hỏi lại, từ hay quên thì hỏi lại sớm.
          </p>
        </div>
        {decks && decks.some((d) => d.cardCount > 0) && (
          <Link
            href="/vocab/review"
            className={`rounded-xl px-4 py-2 text-sm font-medium ${due + fresh > 0 ? "bg-indigo-600 text-white hover:bg-indigo-500" : "border border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"}`}
          >
            {due + fresh > 0 ? `Ôn tập hôm nay · ${waitingLabel(due, fresh)}` : "Hôm nay đã ôn xong"}
          </Link>
        )}
      </header>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
      {!decks && !error && <p className="text-zinc-500">Đang tải…</p>}

      {decks && (
        <>
          {decks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
              Chưa có bộ thẻ nào. Tạo một bộ thẻ bên dưới, hoặc bấm <kbd className="rounded border px-1 font-mono">V</kbd> khi
              đang nghe để lưu từ mới (bộ thẻ của bài được tạo tự động).
            </p>
          ) : (
            <ul className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
              {decks.map((deck) => (
                <li key={deck.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/vocab/${deck.id}`} className="font-medium hover:text-indigo-600 dark:hover:text-indigo-400">
                      {deck.name}
                    </Link>
                    <p className="text-xs text-zinc-500">
                      {deck.cardCount} thẻ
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
                  <span className="text-sm tabular-nums">
                    {deck.dueCount > 0 && <span className="text-indigo-600 dark:text-indigo-400">{deck.dueCount} cần ôn</span>}
                    {deck.dueCount > 0 && deck.newCount > 0 && <span className="text-zinc-400"> · </span>}
                    {deck.newCount > 0 && <span className="text-emerald-600 dark:text-emerald-400">{deck.newCount} mới</span>}
                    {deck.dueCount + deck.newCount === 0 && deck.cardCount > 0 && <span className="text-zinc-400">đã ôn xong</span>}
                  </span>
                  {deck.dueCount + deck.newCount > 0 && (
                    <Link
                      href={`/vocab/${deck.id}/review`}
                      className="rounded-lg border border-indigo-300 px-3 py-1 text-sm text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950"
                    >
                      Ôn
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}

          <form
            onSubmit={add}
            className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 className="text-sm font-semibold">Bộ thẻ mới</h2>
            <div className="flex flex-wrap gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                placeholder="Tên, vd. Du lịch, IELTS Unit 1"
                className="min-w-48 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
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
              <button
                type="submit"
                disabled={!name.trim()}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                Tạo
              </button>
            </div>
            {formError && <p className="text-sm text-red-600 dark:text-red-400">{formError}</p>}
            <p className="text-xs text-zinc-500">
              Nhập sẵn danh sách từ bằng file CSV trong trang của bộ thẻ (cột: từ, nghĩa, phiên âm, ví dụ, ghi chú).
            </p>
          </form>
        </>
      )}
    </div>
  );
}
