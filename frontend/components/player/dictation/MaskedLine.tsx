import { cx } from "@/lib/cx";
import { maskWord } from "@/lib/dictation";

type WordState = "correct" | "hinted" | "shown" | "hidden";

/** Sage = typed right, honey = opened with a hint, plain = answer shown, stars = still hidden. */
const STYLES: Record<WordState, string> = {
  correct: "animate-fade-in font-semibold text-success-strong",
  hinted: "animate-fade-in bg-honey-soft font-semibold text-honey-ink",
  shown: "animate-fade-in text-ink underline decoration-line-strong decoration-dotted underline-offset-4",
  hidden: "font-mono tracking-wider text-ink-muted",
};

interface MaskedLineProps {
  words: readonly string[];
  /** Places of the words typed right so far. */
  correct: ReadonlySet<number>;
  /** Places of the words opened with a hint. */
  hinted: ReadonlySet<number>;
  /** Show every word (the answer). */
  showAll: boolean;
}

/** The line as "*** ****": one box per word, so the learner sees how many words to type. */
export function MaskedLine({ words, correct, hinted, showAll }: MaskedLineProps) {
  return (
    <p className="flex flex-wrap gap-x-1.5 gap-y-2 rounded-control bg-sunken px-3 py-3 text-lg leading-snug shadow-well">
      {words.map((word, i) => {
        const state: WordState = correct.has(i) ? "correct" : hinted.has(i) ? "hinted" : showAll ? "shown" : "hidden";
        return (
          // The key changes with the state, so a word fades in when it is revealed.
          <span key={`${i}-${state}`} className={cx("rounded-md px-1", STYLES[state])}>
            {state === "hidden" ? maskWord(word) : word}
          </span>
        );
      })}
    </p>
  );
}
