import { type DictationResult, firstMistake } from "@/lib/dictation";

const HINT = "rounded-md bg-honey-soft px-1 font-semibold text-honey-ink";
const CROSSED = "text-danger-strong line-through";

/**
 * The check after Enter, like dailydictation.com: the words right so far, then the first
 * mistake with the right word as a hint, and nothing after it (the rest stays hidden).
 */
export function CheckResult({ result, hints }: { result: DictationResult; hints: number }) {
  const scoreColor =
    result.score >= 90 ? "text-success-strong" : result.score >= 60 ? "text-honey-strong" : "text-danger-strong";
  const stop = firstMistake(result);
  const shown = stop < 0 ? result.words : result.words.slice(0, stop + 1);
  const mistake = stop < 0 ? null : result.words[stop];
  // Expected words left hidden after the mistake ("extra" words do not count).
  const hidden = stop < 0 ? 0 : result.words.slice(stop + 1).filter((w) => w.kind !== "extra").length;

  return (
    <div className="animate-fade-in rounded-control border border-line bg-surface p-3">
      <p className="mb-2 text-sm">
        <b className={scoreColor}>{result.score}%</b> · đúng {result.correct}/{result.total} từ
        {hints > 0 && ` · ${hints} gợi ý`}
      </p>
      <p className="leading-loose">
        {shown.map((w, k) => {
          if (w.kind === "ok") return <span key={k} className="mr-1 text-success-strong">{w.word}</span>;
          if (w.kind === "missing")
            return (
              <span key={k} title="Thiếu từ này" className={`mr-1 ${HINT}`}>
                {w.word}
              </span>
            );
          if (w.kind === "extra")
            return (
              <span key={k} title="Từ thừa" className={`mr-1 ${CROSSED}`}>
                {w.typed}
              </span>
            );
          return (
            <span key={k} className="mr-1">
              <span className={CROSSED}>{w.typed}</span> <span className={HINT}>{w.word}</span>
            </span>
          );
        })}
        {hidden > 0 && (
          <span className="text-ink-muted" title={`Còn ${hidden} từ phía sau`}>
            …
          </span>
        )}
      </p>
      {mistake && (
        <p className="mt-1 text-sm text-ink-muted">
          {mistake.kind === "wrong" && (
            <>
              Sai ở từ <b className="text-honey-ink">{mistake.word}</b> (bạn gõ “{mistake.typed}”).
            </>
          )}
          {mistake.kind === "missing" && (
            <>
              Thiếu từ <b className="text-honey-ink">{mistake.word}</b>.
            </>
          )}
          {mistake.kind === "extra" && <>Thừa từ “{mistake.typed}”, xóa từ này.</>}{" "}
          Sửa rồi Enter để kiểm tra lại, hoặc Enter ngay để sang câu sau.
        </p>
      )}
    </div>
  );
}
