"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ApiError, translateLine } from "@/lib/api";
import { Button } from "../ui/Button";
import { linkClass } from "../ui/link-styles";

interface LineTranslationProps {
  text: string;
  compact?: boolean;
  /** Only the current dictation exercise prefetches. Transcript lines stay manual. */
  dictation?: "typing" | "solved";
}

type Result = { translation: string; error?: never } | { error: string; translation?: never };

export const LineTranslation = memo(function LineTranslation(props: LineTranslationProps) {
  return <Translation key={props.text} {...props} />;
});

function Translation({ text, compact = false, dictation }: LineTranslationProps) {
  const [requested, setRequested] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const output = useRef<HTMLParagraphElement>(null);
  const solved = dictation === "solved";
  const open = solved ? !dismissed : manualOpen;
  const shouldLoad = dictation !== undefined || requested;

  useEffect(() => {
    if (!shouldLoad || result || !text.trim()) return;
    let active = true;
    translateLine(text).then(
      (value) => {
        if (active) setResult(value);
      },
      (error: unknown) => {
        if (!active) return;
        const message = error instanceof ApiError && (error.status === 503 || error.status === 502)
          ? error.message : "Không thể tải bản dịch. Hãy thử lại sau.";
        setResult({ error: message });
      },
    );
    return () => { active = false; };
  }, [shouldLoad, result, text]);

  useEffect(() => {
    if (solved && open) output.current?.scrollIntoView({ block: "nearest" });
  }, [solved, open, result]);

  const toggle = () => {
    if (solved) setDismissed(open);
    else setManualOpen(!open);
    if (!open) {
      setRequested(true);
      if (result?.error) setResult(null);
    }
  };

  return (
    <>
      <Button variant="ghost" size={compact ? "xs" : "md"} aria-expanded={open} onClick={toggle}>
        {open ? "Ẩn dịch" : "Dịch"}
      </Button>
      {open && (
        <p ref={output} role="status" className="col-span-full basis-full rounded-control bg-sunken px-4 py-2 text-sm leading-relaxed wrap-anywhere">
          {!result ? "Đang dịch…" : result.error ? (
            <>
              {result.error}{" "}
              <button type="button" className={linkClass} onClick={() => setResult(null)}>Thử dịch lại</button>{" · "}
              <a
                href={`https://translate.google.com/?${new URLSearchParams({ sl: "en", tl: "vi", text, op: "translate" })}`}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                Xem câu gốc và bản dịch trên Google Dịch ↗
              </a>
            </>
          ) : result.translation}
        </p>
      )}
    </>
  );
}
