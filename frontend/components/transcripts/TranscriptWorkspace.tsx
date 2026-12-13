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
  type TranscriptLine,
} from "@/lib/api";
import { isSubtitleFile, linesToTranscript, parseSubtitles, withLineEnds } from "@/lib/transcript";
import { LinesEditor } from "./LinesEditor";
import { SyncPanel } from "./SyncPanel";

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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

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

  const replaceAll = (next: TranscriptLine[], source: string) => {
    if (next.length === 0) return setMessage({ kind: "error", text: `Không đọc được dòng nào từ ${source}.` });
    if (lines.length > 0 && !window.confirm(`Thay ${lines.length} dòng hiện có bằng ${next.length} dòng từ ${source}?`)) return;
    change(next);
    setTab(next.every((l) => l.startSec !== null) ? "edit" : tab);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    replaceAll(isSubtitleFile(file.name) ? parseSubtitles(text) : linesToTranscript(text.split(/\r?\n/)), file.name);
  };

  const save = async () => {
    const clean = lines.map((l) => ({ ...l, text: l.text.trim() })).filter((l) => l.text);
    setBusy(true);
    try {
      const saved = await saveTranscript(trackId, label.trim() || null, withLineEnds(clean, track?.durationSec ?? null));
      setLines(saved.lines.map(({ speaker, text, startSec, endSec }) => ({ speaker, text, startSec, endSec })));
      setExists(true);
      setDirty(false);
      setMessage({ kind: "ok", text: `Đã lưu ${saved.lines.length} dòng.` });
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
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
      setMessage({ kind: "ok", text: "Đã xóa lời thoại." });
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
    }
  };

  if (!track) {
    return <p className={message ? "text-red-600" : "text-zinc-500"}>{message?.text ?? "Đang tải…"}</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-4 text-sm">
        <Link href={`/listen/${trackId}`} className="text-indigo-600 hover:underline dark:text-indigo-400">
          ← Về trang nghe
        </Link>
        {track.folderId && (
          <Link href={`/folders/${track.folderId}/transcripts`} className="text-indigo-600 hover:underline dark:text-indigo-400">
            Nhập từ PDF của thư mục
          </Link>
        )}
      </div>

      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Lời thoại · {track.title}</h1>
        <label className="flex items-center gap-2 text-sm text-zinc-500">
          Nhãn trong sách
          <input
            value={label}
            maxLength={100}
            placeholder="vd. CD1 Track 3"
            onChange={(e) => {
              setLabel(e.target.value);
              setDirty(true);
            }}
            className="rounded-lg border border-zinc-300 bg-transparent px-2 py-1 text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"
          />
        </label>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="flex overflow-hidden rounded-lg border border-zinc-300 dark:border-zinc-700">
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
              className={`px-3 py-1.5 ${tab === value ? "bg-indigo-600 text-white" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"}`}
            >
              {text}
            </button>
          ))}
        </div>
        <label className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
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
        <button type="button" onClick={() => setPasting((v) => !v)} className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
          Dán chữ
        </button>
        {exists && (
          <button type="button" onClick={() => void remove()} className="rounded-lg px-3 py-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
            Xóa lời thoại
          </button>
        )}
        <span className="ml-auto text-xs text-zinc-500">{dirty ? "Có thay đổi chưa lưu" : exists ? "Đã lưu" : ""}</span>
        <button
          type="button"
          disabled={busy || !dirty}
          onClick={() => void save()}
          className="rounded-lg bg-indigo-600 px-4 py-1.5 font-medium text-white disabled:opacity-50"
        >
          {busy ? "Đang lưu…" : "Lưu"}
        </button>
      </div>

      {message && (
        <p className={`text-sm ${message.kind === "ok" ? "text-emerald-600" : "text-red-600"}`}>{message.text}</p>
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
        <LinesEditor lines={lines} onChange={change} />
      ) : lines.length > 0 ? (
        <SyncPanel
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
        <p className="text-sm text-zinc-500">Chưa có lời thoại để khớp thời gian.</p>
      )}
    </div>
  );
}

function PasteBox({ onSubmit, onCancel }: { onSubmit: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder={"Dán lời thoại vào đây, ví dụ:\nA: Hello, how can I help you?\nB: I'd like to book a room."}
        className="rounded-lg border border-zinc-300 bg-transparent p-2 text-sm dark:border-zinc-700"
      />
      <div className="flex gap-2">
        <button type="button" disabled={!text.trim()} onClick={() => onSubmit(text)} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm text-white disabled:opacity-50">
          Dùng chữ này
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-sm text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          Hủy
        </button>
      </div>
    </div>
  );
}
