"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { hasClip, useClipPlayer } from "@/hooks/useClipPlayer";
import { ApiError, getReviewQueue, type Rating, type ReviewQueue, type ReviewQueueCard, reviewCard } from "@/lib/api";
import { REVIEW_SHORTCUTS } from "@/lib/shortcuts";
import { speak } from "@/lib/speech";
import { formatInterval, RATING_LABELS, RATING_ORDER, RELEARN_PREVIEW, sameWord } from "@/lib/vocab";
import { BackLink } from "../ui/BackLink";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ButtonLink } from "../ui/ButtonLink";
import { Card } from "../ui/Card";
import { Kbd } from "../ui/Kbd";
import { Notice } from "../ui/Notice";
import { SegmentedControl } from "../ui/SegmentedControl";
import { EarPrompt } from "./EarPrompt";
import { SpeakButton } from "./SpeakButton";

/** look: see the word, recall its meaning. ear: hear it (its sentence, or the browser's voice), type it. */
type ReviewMode = "look" | "ear";
const MODES: [ReviewMode, string][] = [
  ["look", "Nhìn từ"],
  ["ear", "Nghe & gõ"],
];

/** Forgot = clay, hard = honey, good = solid peach (the usual answer), easy = sage. */
const RATING_STYLES: Record<Rating, string> = {
  again: "border-danger/40 bg-danger-soft text-danger-ink",
  hard: "border-honey/60 bg-honey-soft text-honey-ink",
  good: "border-accent bg-accent text-on-accent",
  easy: "border-success/50 bg-success-soft text-success-ink",
};

const EMPTY_COUNTS: Record<Rating, number> = { again: 0, hard: 0, good: 0, easy: 0 };

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

/** The example with the word in bold (any case), so the eye finds it at once. */
function Highlighted({ text, word }: { text: string; word: string }) {
  const escaped = word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="rounded-md bg-accent-soft px-1 font-semibold text-ink not-italic">
            {part}
          </strong>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function ReviewSession({ deckId }: { deckId?: number }) {
  const [meta, setMeta] = useState<Omit<ReviewQueue, "cards"> | null>(null);
  const [queue, setQueue] = useState<ReviewQueueCard[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [error, setError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [version, setVersion] = useState(0);
  const [mode, setMode] = useState<ReviewMode>("look");
  /** What was typed by ear for the card on screen, once checked. */
  const [answer, setAnswer] = useState<{ typed: string; right: boolean } | null>(null);
  /** The card (by place in the queue) that already played by itself, by ear. */
  const heardFor = useRef<number | null>(null);
  const clip = useClipPlayer();
  const backHref = deckId ? `/vocab/${deckId}` : "/vocab";

  useEffect(() => {
    let cancelled = false;
    getReviewQueue(deckId).then(
      ({ cards, ...rest }) => {
        if (cancelled) return;
        setMeta(rest);
        setQueue(cards);
        setIndex(0);
        setRevealed(false);
        setAnswer(null);
        heardFor.current = null;
      },
      (e: unknown) => !cancelled && setError(e instanceof ApiError ? e.message : "Có lỗi xảy ra."),
    );
    return () => {
      cancelled = true;
    };
  }, [deckId, version]);

  const card = queue[index] as ReviewQueueCard | undefined;
  const reviewed = Object.values(counts).reduce((a, b) => a + b, 0);

  // Read the new word aloud when it appears, if asked to (by ear, the card plays itself below).
  const spokenFor = useRef<number | null>(null);
  useEffect(() => {
    if (!autoSpeak || mode !== "look" || !card || spokenFor.current === index) return;
    spokenFor.current = index;
    speak(card.word);
  }, [autoSpeak, mode, card, index]);

  /** By ear: the card's sentence from its track, else the word in the browser's voice. */
  const listen = useCallback(() => {
    if (!card) return;
    if (hasClip(card)) clip.toggle(card);
    else speak(card.word);
  }, [card, clip]);

  // By ear, each new card plays once by itself.
  useEffect(() => {
    if (mode !== "ear" || !card || revealed || heardFor.current === index) return;
    heardFor.current = index;
    if (hasClip(card)) clip.play(card);
    else speak(card.word);
  }, [mode, card, index, revealed, clip]);

  const reveal = useCallback(() => setRevealed(true), []);

  const rate = useCallback(
    async (rating: Rating) => {
      if (!card || !revealed || busy) return;
      setBusy(true);
      setError(null);
      try {
        const updated = await reviewCard(card.id, rating);
        clip.stop();
        setCounts((c) => ({ ...c, [rating]: c[rating] + 1 }));
        // Forgotten: see it again at the end of this session.
        if (rating === "again") setQueue((q) => [...q, { ...updated, preview: RELEARN_PREVIEW }]);
        setIndex((i) => i + 1);
        setRevealed(false);
        setAnswer(null);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Không lưu được câu trả lời.");
      } finally {
        setBusy(false);
      }
    },
    [card, revealed, busy, clip],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!card || event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if ((key === " " || key === "enter") && !revealed) {
        event.preventDefault();
        reveal();
      } else if (revealed && ["1", "2", "3", "4"].includes(key)) {
        event.preventDefault();
        void rate(RATING_ORDER[Number(key) - 1]);
      } else if (key === "s") {
        speak(card.word);
      } else if (key === "e" && revealed && card.example) {
        speak(card.example);
      } else if (key === "c" && hasClip(card)) {
        clip.toggle(card);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, revealed, reveal, rate, clip]);

  if (error && !meta) {
    return <Notice>{error}</Notice>;
  }
  if (!meta) return <p className="text-ink-muted">Đang tải thẻ cần ôn…</p>;

  const total = queue.length;
  const header = (
    <div className="flex items-center justify-between gap-3 text-sm">
      <BackLink href={backHref}>{deckId ? "Bộ thẻ" : "Các bộ thẻ"}</BackLink>
      {total > 0 && (
        <span className="rounded-full bg-surface px-3 py-1 font-mono font-semibold text-ink-muted tabular-nums shadow-soft">
          {Math.min(index, total)}/{total}
        </span>
      )}
    </div>
  );

  if (!card) {
    // Due cards beyond this batch (each "again" added one card to the queue). New cards past
    // the daily limit wait for tomorrow, so they do not count.
    const more = meta.dueCount > total - counts.again - meta.newCount;
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Card tone="success" padding="lg" className="flex flex-col items-center gap-3 py-10 text-center">
          {reviewed === 0 ? (
            <>
              <p className="font-heading text-2xl font-semibold text-success-ink">Không có thẻ nào cần ôn hôm nay 🎉</p>
              {meta.newTotal > 0 && (
                <p className="text-sm text-ink-muted">
                  Còn {meta.newTotal} thẻ mới, mỗi ngày học tối đa 20 thẻ mới để không bị quá tải.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="font-heading text-2xl font-semibold text-success-ink">Xong buổi ôn! Đã trả lời {reviewed} lần.</p>
              <p className="flex flex-wrap justify-center gap-2 text-sm">
                {RATING_ORDER.map((r) => (
                  <span key={r} className={`rounded-full border px-3 py-1 ${RATING_STYLES[r]}`}>
                    {RATING_LABELS[r]}: <b className="tabular-nums">{counts[r]}</b>
                  </span>
                ))}
              </p>
              {more && (
                <Button
                  variant="primary"
                  pill
                  onClick={() => {
                    setCounts(EMPTY_COUNTS);
                    setVersion((v) => v + 1);
                  }}
                >
                  Ôn tiếp
                </Button>
              )}
            </>
          )}
          <ButtonLink href={backHref} variant="ghost" size="sm" pill>
            Về {deckId ? "bộ thẻ" : "danh sách bộ thẻ"}
          </ButtonLink>
        </Card>
      </div>
    );
  }

  const isNew = card.dueDay === null && card.repetitions === 0 && card.lapses === 0;
  const byEar = mode === "ear" && !revealed;
  /** By ear, the answer to pick when the word was typed right, or not. */
  const suggested: Rating | null = mode === "ear" && revealed ? (answer?.right ? "good" : "again") : null;

  return (
    <div className="flex flex-col gap-4">
      {header}
      <div className="flex justify-center">
        <SegmentedControl label="Cách ôn" value={mode} options={MODES} onChange={setMode} />
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-sunken shadow-well">
        <div className="h-full rounded-full bg-accent" style={{ width: `${(index / total) * 100}%` }} />
      </div>

      <Card padding="lg" className="flex min-h-80 flex-col items-center gap-4 py-8 text-center shadow-raised">
        <p className="flex flex-wrap items-center justify-center gap-2 text-xs text-ink-muted">
          {card.deckName}
          {isNew && <Badge tone="success">mới</Badge>}
          {card.lapses > 0 && <Badge tone="honey">đã quên {card.lapses} lần</Badge>}
        </p>
        {byEar ? (
          <EarPrompt
            key={index}
            card={card}
            hasClip={hasClip(card)}
            playing={clip.playingId === card.id}
            onListen={listen}
            onAnswer={(typed) => {
              setAnswer({ typed, right: sameWord(typed, card.word) });
              reveal();
            }}
            onGiveUp={reveal}
          />
        ) : (
          <>
            <p className="flex items-center gap-2 font-heading text-5xl font-semibold tracking-tight">
              {card.word}
              <SpeakButton text={card.word} className="text-2xl" />
            </p>
            {hasClip(card) && (
              <Button size="sm" pill onClick={() => clip.toggle(card)}>
                {clip.playingId === card.id ? "■ Dừng" : "▶ Nghe câu gốc (C)"}
              </Button>
            )}
          </>
        )}
        {mode === "ear" && revealed && (
          <Notice tone={answer?.right ? "success" : "danger"} className="animate-fade-in">
            {answer === null ? (
              "Chưa nghe ra từ này: nên chọn Quên để gặp lại sớm."
            ) : answer.right ? (
              <b>Đúng rồi!</b>
            ) : (
              <>
                Bạn gõ “<b>{answer.typed.trim()}</b>”, đáp án là “<b>{card.word}</b>”.
              </>
            )}
          </Notice>
        )}

        {byEar ? null : revealed ? (
          <div className="flex w-full animate-fade-in flex-col items-center gap-2 border-t border-dashed border-line pt-4">
            {(card.phonetic || card.partOfSpeech) && (
              <p className="flex flex-wrap items-center justify-center gap-2 text-ink-muted">
                {card.phonetic}
                {card.partOfSpeech && <Badge>{card.partOfSpeech}</Badge>}
              </p>
            )}
            {card.meaning && <p className="text-2xl font-semibold">{card.meaning}</p>}
            {card.example && (
              <p className="max-w-xl leading-relaxed text-ink-muted italic">
                “<Highlighted text={card.example} word={card.word} />”{" "}
                <SpeakButton text={card.example} label="Đọc câu ví dụ (E)" className="not-italic" />
              </p>
            )}
            {card.synonyms && (
              <p className="max-w-xl text-sm text-ink-muted">
                <span title="Từ đồng nghĩa">≈</span> {card.synonyms}
              </p>
            )}
            {card.note && <p className="max-w-xl text-sm text-ink-muted">{card.note}</p>}
            {!card.meaning && !card.example && !card.note && (
              <p className="text-sm text-ink-muted">Thẻ chưa có nghĩa — sửa thẻ trong trang bộ thẻ để thêm.</p>
            )}
          </div>
        ) : (
          <Button variant="primary" size="lg" pill onClick={reveal} className="mt-auto">
            Xem nghĩa <span className="text-xs font-normal">(Space)</span>
          </Button>
        )}
      </Card>

      {revealed && (
        <div className="grid animate-fade-in grid-cols-2 gap-2 sm:grid-cols-4">
          {RATING_ORDER.map((r, i) => (
            <button
              key={r}
              type="button"
              disabled={busy}
              onClick={() => void rate(r)}
              className={`lift flex flex-col items-center gap-0.5 rounded-control border py-2.5 shadow-soft disabled:cursor-not-allowed disabled:opacity-50 ${RATING_STYLES[r]} ${suggested === r ? "ring-2 ring-ink/40 ring-offset-2 ring-offset-canvas" : ""}`}
            >
              <span className="font-bold">
                {RATING_LABELS[r]} <span className="font-mono text-xs font-semibold">{i + 1}</span>
              </span>
              <span className="text-xs">{formatInterval(card.preview[r])}</span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-danger-strong">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} />
          Tự đọc từ khi hiện thẻ
        </label>
        <details>
          <summary className="cursor-pointer font-semibold hover:text-ink">Phím tắt</summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {REVIEW_SHORTCUTS.map((s) => (
              <li key={s.keys}>
                <Kbd>{s.keys}</Kbd> {s.action}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
