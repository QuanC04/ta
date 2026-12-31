import type { LookupStatus } from "@/hooks/useWordLookup";
import type { WordInfo } from "@/lib/api";

interface LookupStatusLineProps {
  status: LookupStatus;
  info: WordInfo | null;
  message: string;
  canLookup: boolean;
  onLookup: () => void;
}

/** Where the filled fields came from: the pronunciation is always the dictionary's. */
function sourceText(info: WordInfo): string {
  const phonetic = info.phonetic ? "phiên âm: từ điển" : "từ điển không có phiên âm";
  if (info.source !== "dictionary") {
    const provider = info.source === "vilao" ? "Vilao" : "Gemini";
    return `Đã tra, chỉ điền ô trống · ${phonetic} · nghĩa, ví dụ, đồng nghĩa: ${provider}`;
  }
  return `Đã tra, chỉ điền ô trống · ${phonetic} · từ loại, ví dụ, đồng nghĩa: từ điển (chưa có nghĩa tiếng Việt)`;
}

/** One line under the word: lookup progress or result, and a button to look up again. */
export function LookupStatusLine({ status, info, message, canLookup, onLookup }: LookupStatusLineProps) {
  if (!canLookup && status === "idle") return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted" aria-live="polite">
      {status === "loading" && <span>Đang tra từ điển…</span>}
      {status === "found" && info && <span>{sourceText(info)}</span>}
      {(status === "missing" || status === "error") && (
        <span className={status === "error" ? "text-danger-strong" : undefined}>{message}</span>
      )}
      {canLookup && status !== "loading" && (
        <button
          type="button"
          onClick={onLookup}
          className="rounded-full border border-line bg-surface px-2 py-0.5 font-semibold text-ink hover:bg-sunken"
        >
          {status === "idle" ? "Tra từ điển" : "Tra lại"}
        </button>
      )}
    </p>
  );
}
