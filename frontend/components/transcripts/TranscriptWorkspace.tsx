"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ApiError,
  audioSrc,
  deleteTranscript,
  getTrack,
  getTranscript,
  saveProgress,
  saveTranscript,
  type Track,
  type TranscribeResult,
  transcribeTrack,
  type TranscriptLine,
} from "@/lib/api";
import { useToast } from "@/hooks/useToast";
import { useWhisperJob } from "@/hooks/useWhisperJob";
import { estimatedAlignSeconds } from "@/lib/align";
import {
  isSubtitleFile,
  linesToTranscript,
  parseSubtitles,
  splitLineForDictation,
  withLineEnds,
  wordsToTranscript,
} from "@/lib/transcript";
import { LinesEditor } from "./LinesEditor";
import { SyncPanel } from "./SyncPanel";
import { TrackPdfImport } from "./TrackPdfImport";
import { WhisperProgress } from "./WhisperProgress";
import { BackLink } from "../ui/BackLink";
import { linkClass } from "../ui/link-styles";

type Tab = "edit" | "sync";

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "Có lỗi xảy ra.");

/** A track's transcript: fix the text, then sync it with the audio. */
export function TranscriptWorkspace({ trackId }: { trackId: number }) {
  const [track, setTrack] = useState<Track | null>(null);
  const [label, setLabel] = useState("");
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [exists, setExists] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<Tab>("edit");
  const [pasting, setPasting] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    Promise.all([getTrack(trackId), getTranscript(trackId)])
      .then(([t, transcript]) => {
        if (cancelled) return;
        setTrack(t);
        if (transcript) {
          setExists(true);
          setLabel(transcript.label ?? "");
          setLines(transcript.lines.map(({ speaker, text, startSec, endSec }) => ({ speaker, text, startSec, endSec })));
          if (transcript.lines.length > 0 && transcript.lines.some((l) => l.startSec === null)) setTab("sync");
        }
      })
      .catch((e: unknown) => !cancelled && setMessage({ kind: "error", text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  // Ask before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (next: TranscriptLine[]) => {
    setLines(next);
    setDirty(true);
    setMessage(null);
  };

  /** Replaces every line (after asking when some exist); false when nothing changed. */
  const replaceAll = (next: TranscriptLine[], source: string): boolean => {
    if (next.length === 0) {
      setMessage({ kind: "error", text: `Không đọc được dòng nào từ ${source}.` });
      return false;
    }
    if (lines.length > 0 && !window.confirm(`Thay ${lines.length} dòng hiện có bằng ${next.length} dòng từ ${source}?`)) return false;
    change(next);
    setTab(next.every((l) => l.startSec !== null) ? "edit" : tab);
    return true;
  };

  // "Whisper chép lời": a transcript for a track without one (no PDF), with start times.
  const transcriber = useWhisperJob<{ before: TranscriptLine[]; result: TranscribeResult }>(({ before, result }) => {
    const { lines: next, label: heardLabel } = wordsToTranscript(result.words);
    if (next.length === 0) {
      setMessage({ kind: "error", text: "Whisper không nghe ra lời nào trong bài này." });
      return "";
    }
    const edited = lines !== before && lines.length > 0;
    if (edited && !window.confirm(`Lời thoại đã đổi trong lúc Whisper nghe. Vẫn thay ${lines.length} dòng bằng ${next.length} câu Whisper chép?`)) {
      setMessage({ kind: "ok", text: "Đã giữ lời thoại đang sửa. Bấm “Whisper chép lời” lần nữa sẽ có ngay, không phải nghe lại." });
      return "";
    }
    change(next);
    if (!label.trim() && heardLabel) setLabel(heardLabel);
    setTab("edit");
    setMessage({
      kind: "ok",
      text: `Whisper đã chép ${next.length} câu${result.cached ? " (dùng lại kết quả nghe lần trước)" : ""}, có sẵn mốc thời gian. Soát chữ (nhất là tên riêng và số), thêm tên người nói nếu cần, rồi bấm Lưu.`,
    });
    return "";
  });

  const transcribe = () => {
    if (transcriber.installed === false) {
      setMessage({ kind: "error", text: "Whisper chưa được cài: chạy backend\\scripts\\install-whisper.ps1, hoặc đặt WORKERS_AI_TOKEN trong backend/.env để dùng Cloudflare Workers AI, rồi khởi động lại backend." });
      return;
    }
    if (lines.length > 0 && !window.confirm(`Whisper sẽ nghe bài và thay ${lines.length} dòng hiện có bằng lời chép được. Tiếp tục?`)) return;
    setMessage(null);
    const before = lines;
    transcriber.run((signal) => transcribeTrack(trackId, false, signal).then((result) => ({ before, result })));
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    replaceAll(isSubtitleFile(file.name) ? parseSubtitles(text) : linesToTranscript(text.split(/\r?\n/)), file.name);
  };

  /** Cuts every long line into dictation-sized sentences; new pieces are synced afterwards. */
  const splitAll = () => {
    const next = lines.flatMap(splitLineForDictation);
    if (next.length === lines.length) {
      return setMessage({ kind: "ok", text: "Các dòng đã đủ ngắn, không cần tách thêm." });
    }
    if (!window.confirm(`Tách ${lines.length} dòng thành ${next.length} dòng? Các câu mới cần khớp thời gian lại.`)) return;
    change(next);
    setMessage({ kind: "ok", text: `Đã tách thành ${next.length} dòng. Bấm Lưu, rồi sang "2. Khớp thời gian" cho các câu mới.` });
  };

  const save = async () => {
    const clean = lines.map((l) => ({ ...l, text: l.text.trim() })).filter((l) => l.text);
    setBusy(true);
    try {
      const saved = await saveTranscript(trackId, label.trim() || null, withLineEnds(clean, track?.durationSec ?? null));
      setLines(saved.lines.map(({ speaker, text, startSec, endSec }) => ({ speaker, text, startSec, endSec })));
      setExists(true);
      setDirty(false);
      setMessage(null); // e.g. "Bấm Lưu…" no longer applies
      toast.success(`Đã lưu lời thoại (${saved.lines.length} dòng)`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Xóa toàn bộ lời thoại của bài này? Không hoàn tác được.")) return;
    try {
      await deleteTranscript(trackId);
      setLines([]);
      setLabel("");
      setExists(false);
      setDirty(false);
      setMessage(null);
      toast.success("Đã xóa lời thoại");
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  if (!track) {
    return <p className={message ? "text-danger-strong" : "text-ink-muted"}>{message?.text ?? "Đang tải…"}</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-4 text-sm">
        <BackLink href={`/listen/${trackId}`}>Về trang nghe</BackLink>
        {track.folderId && (
          <Link href={`/folders/${track.folderId}/transcripts`} className={`self-center ${linkClass}`}>
            Nhập từ PDF của thư mục
          </Link>
        )}
      </div>

      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Lời thoại · {track.title}</h1>
        <label className="flex items-center gap-2 text-sm text-ink-muted">
          Nhãn trong sách
          <input
            value={label}
            maxLength={100}
            placeholder="vd. CD1 Track 3"
            onChange={(e) => {
              setLabel(e.target.value);
              setDirty(true);
            }}
            className="rounded-lg border border-line-strong/60 bg-transparent px-2 py-1 text-ink"
          />
        </label>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="flex overflow-hidden rounded-lg border border-line-strong/60">
          {(
            [
              ["edit", "1. Sửa chữ"],
              ["sync", "2. Khớp thời gian"],
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              className={`px-3 py-1.5 ${tab === value ? "bg-accent text-on-accent shadow-soft" : "hover:bg-sunken"}`}
            >
              {text}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setImportingPdf((v) => !v)}
          aria-expanded={importingPdf}
          className="rounded-control border border-line-strong/60 px-3 py-1.5 hover:bg-sunken"
        >
          Nhập từ PDF
        </button>
        <label className="cursor-pointer rounded-control border border-line-strong/60 px-3 py-1.5 hover:bg-sunken">
          Tải lên .srt / .vtt / .txt
          <input
            type="file"
            accept=".srt,.vtt,.txt,text/plain,text/vtt"
            className="sr-only"
            onChange={(e) => {
              void importFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button type="button" onClick={() => setPasting((v) => !v)} className="rounded-control border border-line-strong/60 px-3 py-1.5 hover:bg-sunken">
          Dán chữ
        </button>
        <button
          type="button"
          onClick={transcribe}
          disabled={transcriber.status === "running"}
          title="Cho bài không có lời thoại: Whisper nghe bài và chép lời, có sẵn mốc thời gian"
          className="rounded-control border border-line-strong/60 px-3 py-1.5 hover:bg-sunken disabled:opacity-50"
        >
          Whisper chép lời
        </button>
        {lines.length > 0 && (
          <button
            type="button"
            onClick={splitAll}
            title="Tách các dòng dài thành câu ngắn để nghe chép"
            className="rounded-control border border-line-strong/60 px-3 py-1.5 hover:bg-sunken"
          >
            Tách câu
          </button>
        )}
        {exists && (
          <button type="button" onClick={() => void remove()} className="rounded-control px-3 py-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger-strong">
            Xóa lời thoại
          </button>
        )}
        <span className="ml-auto text-xs text-ink-muted">{dirty ? "Có thay đổi chưa lưu" : exists ? "Đã lưu" : ""}</span>
        <button
          type="button"
          disabled={busy || !dirty}
          onClick={() => void save()}
          className="rounded-control bg-accent px-4 py-1.5 font-semibold text-on-accent shadow-soft lift disabled:opacity-50"
        >
          {busy ? "Đang lưu…" : "Lưu"}
        </button>
      </div>

      {transcriber.status === "running" && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-line bg-surface px-4 py-2.5 text-sm">
          <WhisperProgress
            elapsedSec={transcriber.elapsedSec}
            estimateSec={estimatedAlignSeconds(track.durationSec, transcriber.secondsPerAudioSecond)}
            onCancel={() => {
              transcriber.cancel("");
              setMessage({ kind: "ok", text: "Đã hủy: Whisper đã dừng, lời thoại giữ nguyên." });
            }}
          />
        </div>
      )}
      {transcriber.status === "error" && <p className="text-sm text-danger-strong">{transcriber.message}</p>}

      {message && (
        <p className={`text-sm ${message.kind === "ok" ? "text-success-strong" : "text-danger-strong"}`}>{message.text}</p>
      )}

      {importingPdf && (
        <TrackPdfImport
          preferredLabel={label}
          onCancel={() => setImportingPdf(false)}
          onImport={({ lines: next, source, label: partLabel }) => {
            setImportingPdf(false);
            if (!replaceAll(next, source)) return;
            if (!label.trim() && partLabel) setLabel(partLabel);
            setTab("edit");
            setMessage({
              kind: "ok",
              text: `Đã nhập ${next.length} dòng từ ${source}. Soát chữ (OCR có thể đọc sai), bấm Lưu rồi sang "2. Khớp thời gian".`,
            });
          }}
        />
      )}

      {pasting && (
        <PasteBox
          onCancel={() => setPasting(false)}
          onSubmit={(text) => {
            setPasting(false);
            replaceAll(linesToTranscript(text.split(/\r?\n/)), "chữ đã dán");
          }}
        />
      )}

      {tab === "edit" ? (
        <LinesEditor lines={lines} onChange={change} onTranscribe={transcriber.status === "running" ? undefined : transcribe} />
      ) : lines.length > 0 ? (
        <SyncPanel
          trackId={trackId}
          src={audioSrc(track)}
          lines={lines}
          onChange={change}
          onDuration={(durationSec) => {
            // The last line ends with the track: the duration must be known when saving.
            if (track.durationSec !== null) return;
            setTrack({ ...track, durationSec });
            saveProgress(trackId, { durationSec }).catch(() => {});
          }}
        />
      ) : (
        <p className="text-sm text-ink-muted">Chưa có lời thoại để khớp thời gian.</p>
      )}
    </div>
  );
}

function PasteBox({ onSubmit, onCancel }: { onSubmit: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  return (
    <div className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder={"Dán lời thoại vào đây, ví dụ:\nA: Hello, how can I help you?\nB: I'd like to book a room."}
        className="rounded-lg border border-line-strong/60 bg-transparent p-2 text-sm"
      />
      <div className="flex gap-2">
        <button type="button" disabled={!text.trim()} onClick={() => onSubmit(text)} className="rounded-control bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent shadow-soft lift disabled:opacity-50">
          Dùng chữ này
        </button>
        <button type="button" onClick={onCancel} className="rounded-control px-3 py-1.5 text-sm text-ink-muted hover:bg-sunken">
          Hủy
        </button>
      </div>
    </div>
  );
}
