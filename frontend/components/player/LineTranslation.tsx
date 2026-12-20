"use client";

import { memo, useState } from "react";
import { ApiError, translateLine } from "@/lib/api";
import { Button } from "../ui/Button";
import { linkClass } from "../ui/link-styles";

/** One instance per exercise or transcript line. Fetch only on explicit request. */
export const LineTranslation = memo(function LineTranslation({ text, compact = false }: { text: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [translation, setTranslation] = useState("");
  const [error, setError] = useState("");

  const toggle = async () => {
    setOpen(!open);
    if (open || translation || loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await translateLine(text);
      setTranslation(result.translation);
    } catch (e) {
      setError(e instanceof ApiError && (e.status === 503 || e.status === 502) ? e.message : "Không thể tải bản dịch. Hãy thử lại sau.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button variant="ghost" size={compact ? "xs" : "md"} aria-expanded={open} onClick={toggle}>
        {open ? "Ẩn dịch" : "Dịch"}
      </Button>
      {open && (
        <p role="status" className="col-span-full basis-full rounded-control bg-sunken px-4 py-2 text-sm leading-relaxed wrap-anywhere">
          {loading ? "Đang dịch…" : error ? (
            <>
              {error}{" "}
              <a
                href={`https://translate.google.com/?${new URLSearchParams({ sl: "en", tl: "vi", text, op: "translate" })}`}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                Xem câu gốc và bản dịch trên Google Dịch ↗
              </a>
            </>
          ) : translation}
        </p>
      )}
    </>
  );
});
