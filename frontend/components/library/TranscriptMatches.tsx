import Link from "next/link";
import { Fragment } from "react";
import type { TranscriptSearch } from "@/hooks/useTranscriptSearch";
import { listenHref, TRANSCRIPT_SEARCH_LIMIT } from "@/lib/search";
import { Card } from "../ui/Card";
import { Notice } from "../ui/Notice";

/** The searched words in bold, wherever they are in the line (any case). */
function Marked({ text, query }: { text: string; query: string }) {
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded bg-mark-soft px-0.5 text-ink">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

/** Lines of every transcript containing the search; a click opens the track at that line and plays it. */
export function TranscriptMatches({ search, loading }: { search: TranscriptSearch; loading: boolean }) {
  if (search.error) return <Notice>{search.error}</Notice>;
  if (search.query === null) return loading ? <p className="text-sm text-ink-muted">Đang tìm trong lời thoại…</p> : null;

  return (
    <Card as="section" padding="none" className="overflow-hidden" aria-busy={loading}>
      <h2 className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-2.5 text-sm font-bold">
        Câu trong lời thoại
        <span className="font-normal text-ink-muted tabular-nums">
          {loading
            ? "đang tìm…"
            : search.matches.length >= TRANSCRIPT_SEARCH_LIMIT
              ? `${TRANSCRIPT_SEARCH_LIMIT} câu đầu, gõ cụ thể hơn để thu hẹp`
              : `${search.matches.length} câu`}
        </span>
      </h2>
      {search.matches.length === 0 ? (
        <p className="px-4 py-3 text-sm text-ink-muted">Không có câu nào chứa “{search.query}”.</p>
      ) : (
        <ul className="max-h-96 divide-y divide-line overflow-y-auto">
          {search.matches.map((m) => (
            <li key={`${m.trackId}:${m.position}`}>
              <Link
                href={listenHref(m.trackId, m.startSec)}
                className="flex flex-col gap-0.5 px-4 py-2.5 hover:bg-sunken focus-visible:bg-sunken"
                title={m.startSec === null ? "Câu chưa khớp thời gian: mở bài từ đầu" : "Mở bài và phát từ câu này"}
              >
                <span className="truncate text-xs text-ink-muted">
                  {m.title} · câu {m.position + 1}
                  {m.speaker && ` · ${m.speaker}`}
                  {m.startSec === null && " · chưa khớp thời gian"}
                </span>
                <span className="text-sm leading-relaxed">
                  <Marked text={m.text} query={search.query ?? ""} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
