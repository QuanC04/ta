import { Fragment } from "react";
import { splitWords, wordAt } from "@/lib/word-times";

interface LineWordsProps {
  text: string;
  /** When each word of splitWords(text) starts */
  starts: readonly number[];
  time: number;
}

/**
 * The playing line word by word: the words already heard in full ink, the word being heard
 * on a peach mark, the rest dimmed. The mark is a ring, not padding, so the line never reflows.
 */
export function LineWords({ text, starts, time }: LineWordsProps) {
  const at = wordAt(starts, time);
  return splitWords(text).map((word, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className={`${WORD} ${i < at ? HEARD : i === at ? HEARING : AHEAD}`}>{word}</span>
    </Fragment>
  ));
}

const WORD = "rounded-[0.3em] transition-[color,background-color,box-shadow] duration-(--duration-hover)";
const HEARD = "text-ink";
const HEARING = "bg-accent text-on-accent ring-2 ring-accent";
const AHEAD = "text-ink-muted";
