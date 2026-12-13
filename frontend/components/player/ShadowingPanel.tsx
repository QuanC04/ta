"use client";

import { type RefObject, useState } from "react";
import { useRecorder } from "@/hooks/useRecorder";
import { formatPreciseTime } from "@/lib/format";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";

export interface ShadowSegment {
  start: number;
  end: number;
  /** what is said, when the segment is a transcript line */
  text?: string;
  speaker?: string | null;
  title: string;
}

interface ShadowingPanelProps {
  segment: ShadowSegment | null;
  audioRef: RefObject<HTMLAudioElement | null>;
  playRange: (start: number, end: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
}

/** Recording may run a bit longer than the model: people speak slower when copying. */
const RECORD_FACTOR = 1.5;
const RECORD_EXTRA_SEC = 2;

/** Resolves when the main audio pauses (the end of a played range). */
function whenPaused(audio: HTMLAudioElement): Promise<void> {
  return new Promise((resolve) => audio.addEventListener("pause", () => resolve(), { once: true }));
}

function playUrl(url: string): Promise<void> {
  const el = new Audio(url);
  return new Promise((resolve) => {
    el.onended = () => resolve();
    el.onerror = () => resolve();
    void el.play().catch(() => resolve());
  });
}

/**
 * Shadowing: listen to a line (or the A-B segment), record yourself saying it, then play
 * the model and your voice one after the other. Recordings stay in this browser tab.
 */
export function ShadowingPanel({ segment, audioRef, playRange, onPrev, onNext }: ShadowingPanelProps) {
  const recorder = useRecorder();
  const [takes, setTakes] = useState<Map<string, string>>(new Map());
  const [autoRecord, setAutoRecord] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  if (!segment) {
    return (
      <p className="text-sm text-ink-muted">
        Chọn một đoạn để luyện: khớp thời gian cho lời thoại (mỗi câu là một đoạn), hoặc đặt đoạn lặp A-B bằng phím A và B.
      </p>
    );
  }

  const key = `${segment.start.toFixed(2)}-${segment.end.toFixed(2)}`;
  const take = takes.get(key);
  const length = segment.end - segment.start;

  const playModel = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    playRange(segment.start, segment.end);
    await whenPaused(audio);
  };

  const record = async () => {
    setBusy("record");
    const url = await recorder.record(length * RECORD_FACTOR + RECORD_EXTRA_SEC);
    if (url) setTakes((t) => new Map(t).set(key, url));
    setBusy(null);
  };

  const listenThenRecord = async () => {
    setBusy("model");
    await playModel();
    if (autoRecord) await record();
    else setBusy(null);
  };

  const compare = async () => {
    if (!take) return;
    setBusy("compare");
    await playModel();
    await playUrl(take);
    setBusy(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {onPrev && (
          <Button size="sm" onClick={onPrev} aria-label="Đoạn trước">
            ←
          </Button>
        )}
        <span className="font-semibold">{segment.title}</span>
        <span className="font-mono text-xs text-ink-muted">
          {formatPreciseTime(segment.start)} – {formatPreciseTime(segment.end)}
        </span>
        {onNext && (
          <Button size="sm" onClick={onNext} aria-label="Đoạn sau">
            →
          </Button>
        )}
      </div>
      {segment.text && (
        <p className="rounded-control bg-sunken p-3 leading-relaxed shadow-well">
          {segment.speaker && <b className="mr-1">{segment.speaker}:</b>}
          {segment.text}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button variant="primary" disabled={busy !== null} onClick={() => void listenThenRecord()}>
          1. Nghe mẫu{autoRecord ? " rồi ghi âm" : ""}
        </Button>
        {recorder.status === "recording" ? (
          <button
            type="button"
            onClick={recorder.stop}
            className="min-h-10 animate-pulse rounded-control bg-danger-soft px-4 text-sm font-semibold text-danger-ink shadow-pressed"
          >
            ■ Đang ghi… bấm để dừng
          </button>
        ) : (
          <Button disabled={busy !== null} onClick={() => void record()} className="text-danger-strong">
            ● 2. Ghi âm
          </Button>
        )}
        <Button disabled={!take || busy !== null} onClick={() => take && void playUrl(take)}>
          3. Nghe giọng mình
        </Button>
        <Button disabled={!take || busy !== null} onClick={() => void compare()}>
          ⇄ So sánh: mẫu rồi mình
        </Button>
        <label className="flex items-center gap-1 text-ink-muted">
          <input type="checkbox" checked={autoRecord} onChange={(e) => setAutoRecord(e.target.checked)} />
          Tự ghi âm ngay sau khi nghe mẫu
        </label>
      </div>

      {recorder.status === "denied" && (
        <Notice>Trình duyệt chưa cho dùng micro. Bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép rồi thử lại.</Notice>
      )}
      {recorder.status === "unsupported" && <Notice>Trình duyệt này không hỗ trợ ghi âm.</Notice>}
      <p className="text-xs text-ink-muted">
        Bản ghi chỉ giữ trong tab này (không lưu lên máy chủ). Ghi tối đa {Math.ceil(length * RECORD_FACTOR + RECORD_EXTRA_SEC)} giây
        mỗi lần.
      </p>
    </div>
  );
}
