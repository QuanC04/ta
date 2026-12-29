import { cx } from "@/lib/cx";
import { type DictationResult, maskWord } from "@/lib/dictation";

type WordState = "correct" | "hinted" | "shown" | "hidden";

/** Sage = typed right, honey = opened with a hint, plain = answer shown, stars = still hidden. */
const STYLES: Record<WordState, string> = {
  correct: "animate-fade-in font-semibold text-success-strong",
  hinted: "animate-fade-in bg-honey-soft font-semibold text-honey-ink",
  shown: "animate-fade-in text-ink underline decoration-line-strong decoration-dotted underline-offset-4",
  hidden: "font-mono tracking-wider text-ink-muted",
};

interface MaskedLineProps {
  comparison: DictationResult;
  checked: boolean;
  /** Places of the words opened with a hint. */
  hinted: ReadonlySet<number>;
  /** Show every word (the answer). */
  showAll: boolean;
  onEdit: (at: number) => void;
}

/** Before checking, explicit hints reveal only the requested words, never the gaps. */
export function MaskedLine({ comparison, checked, hinted, showAll, onEdit }: MaskedLineProps) {
  return (
    <p className="flex flex-wrap gap-x-1 gap-y-2 rounded-control bg-sunken p-3 text-lg leading-snug wrap-anywhere shadow-well">
      {!checked && <b className="self-center text-sm">{showAll ? "Đáp án:" : "Gợi ý:"}</b>}
      {comparison.words.map((entry, i) => {
        if (entry.kind === "extra") {
          return checked && (
            <button key={i} type="button" onClick={() => onEdit(i)} className="cursor-pointer text-danger-strong" title="Xóa từ thừa">
              <s>{entry.typed}</s>
            </button>
          );
        }
        const hint = hinted.has(entry.index);
        if (!checked && !showAll && !hint) return null;
        const state: WordState = checked && entry.kind === "ok" ? "correct" : hint ? "hinted" : showAll ? "shown" : "hidden";
        if (entry.kind === "ok") return <span key={i} className={STYLES[state]}>{entry.word}</span>;
        return (
          <button key={i} type="button" onClick={() => onEdit(i)} title="Điền từ đúng vào ô gõ"
            className="cursor-pointer rounded-md hover:bg-honey-soft pointer-coarse:min-h-9">
            {checked && entry.kind === "wrong" && <s className="mr-1 text-danger-strong">{entry.typed}</s>}
            <span className={cx("rounded-md px-0.5", STYLES[state])}>
              {state === "hidden" ? maskWord(entry.word) : entry.word}
            </span>
          </button>
        );
      })}
    </p>
  );
}
