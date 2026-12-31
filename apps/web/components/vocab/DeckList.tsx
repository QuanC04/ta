"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { useToast } from "@/hooks/useToast";
import { ApiError, createDeck, type Deck, listDecks, listTracks, type Track } from "@/lib/api";
import { waitingLabel } from "@/lib/vocab";
import { Button } from "../ui/Button";
import { ButtonLink } from "../ui/ButtonLink";
import { Card } from "../ui/Card";
import { fieldClass } from "../ui/field-styles";
import { Kbd } from "../ui/Kbd";
import { Notice } from "../ui/Notice";

export function DeckList() {
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [trackId, setTrackId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const toast = useToast();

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
      const deck = await createDeck(name.trim(), trackId ? Number(trackId) : null);
      toast.success(`Đã tạo bộ thẻ "${deck.name}"`);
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
      <header>
        <h1 className="text-4xl font-semibold tracking-tight">Từ vựng</h1>
        <p className="mt-2 text-ink-muted">
          Thẻ ghi nhớ, ôn tập ngắt quãng: từ nào nhớ tốt thì lâu mới hỏi lại, từ hay quên thì hỏi lại sớm.
        </p>
      </header>

      {error && <Notice>{error}</Notice>}
      {!decks && !error && <p className="text-ink-muted">Đang tải…</p>}

      {/* Today's review: the one thing to do on this page, so it gets the colour. */}
      {decks && decks.some((d) => d.cardCount > 0) && (
        <Card tone={due + fresh > 0 ? "accent" : "success"} padding="lg" className="flex flex-wrap items-center gap-4">
          <div className="flex-1">
            <p className="text-xs font-bold tracking-wide text-ink-muted uppercase">Ôn tập hôm nay</p>
            {due + fresh > 0 ? (
              <p className="mt-1 font-heading text-3xl font-semibold">
                <span className="text-accent-strong">{due + fresh} thẻ</span>{" "}
                <span className="text-base font-normal text-ink">· {waitingLabel(due, fresh)}</span>
              </p>
            ) : (
              <p className="mt-1 font-heading text-2xl font-semibold text-success-ink">Hôm nay đã ôn xong ✓</p>
            )}
          </div>
          {due + fresh > 0 && (
            <ButtonLink href="/vocab/review" variant="primary" size="lg" pill>
              Bắt đầu ôn
            </ButtonLink>
          )}
        </Card>
      )}

      {decks && (
        <>
          {decks.length === 0 ? (
            <p className="rounded-card border border-dashed border-line-strong/60 px-4 py-6 text-center text-sm text-ink-muted">
              Chưa có bộ thẻ nào. Tạo một bộ thẻ bên dưới, hoặc bấm <Kbd>V</Kbd> khi đang nghe để lưu từ mới (bộ thẻ của
              bài được tạo tự động).
            </p>
          ) : (
            <Card as="div" padding="none" className="overflow-hidden">
              <ul className="divide-y divide-line">
                {decks.map((deck) => (
                  <li key={deck.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <Link href={`/vocab/${deck.id}`} className="font-semibold underline-offset-2 hover:underline">
                        {deck.name}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {deck.cardCount} thẻ
                        {deck.trackTitle && (
                          <>
                            {" · bài "}
                            <Link href={`/listen/${deck.trackId}`} className="hover:text-ink hover:underline">
                              {deck.trackTitle}
                            </Link>
                          </>
                        )}
                      </p>
                    </div>
                    <span className="flex items-center gap-1.5 text-sm tabular-nums">
                      {deck.dueCount > 0 && (
                        <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent-strong">
                          {deck.dueCount} cần ôn
                        </span>
                      )}
                      {deck.newCount > 0 && (
                        <span className="rounded-full bg-success-soft px-2.5 py-0.5 font-semibold text-success-ink">
                          {deck.newCount} mới
                        </span>
                      )}
                      {deck.dueCount + deck.newCount === 0 && deck.cardCount > 0 && (
                        <span className="text-ink-muted">đã ôn xong</span>
                      )}
                    </span>
                    {deck.dueCount + deck.newCount > 0 && (
                      <ButtonLink href={`/vocab/${deck.id}/review`} size="sm" pill>
                        Ôn
                      </ButtonLink>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card as="div" className="flex flex-col gap-2">
            <form onSubmit={add} className="flex flex-col gap-2">
              <h2 className="text-sm font-bold">Bộ thẻ mới</h2>
              <div className="flex flex-wrap gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  placeholder="Tên, vd. Du lịch, IELTS Unit 1"
                  aria-label="Tên bộ thẻ mới"
                  className={`min-w-48 flex-1 ${fieldClass}`}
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
                <Button type="submit" variant="primary" disabled={!name.trim()}>
                  Tạo
                </Button>
              </div>
              {formError && <p className="text-sm text-danger-strong">{formError}</p>}
              <p className="text-xs text-ink-muted">
                Nhập sẵn danh sách từ bằng file CSV trong trang của bộ thẻ (cột: từ, nghĩa, phiên âm, ví dụ, ghi chú).
              </p>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
