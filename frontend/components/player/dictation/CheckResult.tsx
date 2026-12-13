import type { DictationResult } from "@/lib/dictation";

/** The word-by-word check after Enter: right, missing, wrong (with the right word) and extra. */
export function CheckResult({ result, hints }: { result: DictationResult; hints: number }) {
  const scoreColor =
    result.score >= 90 ? "text-success-strong" : result.score >= 60 ? "text-honey-strong" : "text-danger-strong";
  return (
    <div className="animate-fade-in rounded-control border border-line bg-surface p-3">
      <p className="mb-2 text-sm">
        <b className={scoreColor}>{result.score}%</b> · đúng {result.correct}/{result.total} từ
        {hints > 0 && ` · ${hints} gợi ý`} · Enter để sang câu sau
      </p>
      <p className="leading-loose">
        {result.words.map((w, k) => {
          if (w.kind === "ok") return <span key={k} className="mr-1 text-success-strong">{w.word}</span>;
          if (w.kind === "missing")
            return (
              <span key={k} title="Thiếu từ này" className="mr-1 rounded-md bg-honey-soft px-1 text-honey-ink underline decoration-dotted">
                {w.word}
              </span>
            );
          if (w.kind === "extra")
            return (
              <span key={k} title="Từ thừa" className="mr-1 text-danger-strong line-through">
                {w.typed}
              </span>
            );
          return (
            <span key={k} className="mr-1">
              <span className="text-danger-strong line-through">{w.typed}</span>{" "}
              <span className="rounded-md bg-danger-soft px-1 text-danger-ink">{w.word}</span>
            </span>
          );
        })}
      </p>
    </div>
  );
}
