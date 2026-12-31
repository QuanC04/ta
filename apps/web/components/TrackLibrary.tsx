"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/hooks/useToast";
import { useTranscriptSearch } from "@/hooks/useTranscriptSearch";
import { removeSavedAudio } from "@/lib/track-audio";
import {
  ApiError,
  createFolder,
  deleteFolder,
  deleteTrack,
  type DictationProgress,
  type Folder,
  listDictationProgress,
  listFolders,
  listTracks,
  listTranscriptSummaries,
  type Track,
  type TranscriptSummary,
  updateFolder,
  updateTrack,
  uploadTrack,
} from "@/lib/api";
import { matchesTitle, TRANSCRIPT_SEARCH_MIN } from "@/lib/search";
import { byTitle } from "@/lib/sort";
import { Card } from "./ui/Card";
import { fieldClass } from "./ui/field-styles";
import { Notice } from "./ui/Notice";
import { FolderBar, type FolderFilter } from "./library/FolderBar";
import { TrackRow } from "./library/TrackRow";
import { TranscriptMatches } from "./library/TranscriptMatches";
import { UploadZone } from "./library/UploadZone";

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** Dictation marks are extras: the library still shows when they cannot be loaded. */
const dictationOrNone = () => listDictationProgress().catch((): DictationProgress[] => []);

export function TrackLibrary() {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [transcripts, setTranscripts] = useState<Map<number, TranscriptSummary>>(new Map());
  const [dictation, setDictation] = useState<Map<number, DictationProgress>>(new Map());
  const [filter, setFilter] = useState<FolderFilter>("all");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const searching = query.trim() !== "";
  const transcriptSearch = useTranscriptSearch(query);
  const toast = useToast();

  const load = useCallback(async () => {
    const [t, f, s, d] = await Promise.all([listTracks(), listFolders(), listTranscriptSummaries(), dictationOrNone()]);
    setTracks(t);
    setFolders(f);
    setTranscripts(new Map(s.map((x) => [x.trackId, x])));
    setDictation(new Map(d.map((x) => [x.trackId, x])));
    setLoadError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTracks(), listFolders(), listTranscriptSummaries(), dictationOrNone()])
      .then(([t, f, s, d]) => {
        if (cancelled) return;
        setTracks(t);
        setFolders(f);
        setTranscripts(new Map(s.map((x) => [x.trackId, x])));
        setDictation(new Map(d.map((x) => [x.trackId, x])));
      })
      .catch((e: unknown) => !cancelled && setLoadError(errorText(e, "Có lỗi xảy ra.")));
    return () => {
      cancelled = true;
    };
  }, []);

  const reload = () => load().catch((e: unknown) => setLoadError(errorText(e, "Có lỗi xảy ra.")));

  const shown = useMemo(() => {
    if (!tracks) return null;
    // A search looks through every folder.
    if (query.trim()) return tracks.filter((t) => matchesTitle(t.title, query)).sort(byTitle);
    if (filter === "all") return tracks; // newest first, as the API returns them
    const folderId = filter === "none" ? null : filter;
    return tracks.filter((t) => t.folderId === folderId).sort(byTitle); // playlist order
  }, [tracks, filter, query]);

  const selectedFolder = typeof filter === "number" ? folders.find((f) => f.id === filter) : undefined;
  const unfiledCount = tracks?.filter((t) => t.folderId === null).length ?? 0;

  /** Runs a change, tells how it went, then reloads the library. */
  const act = async (action: () => Promise<unknown>, done: string, fallback: string) => {
    try {
      await action();
    } catch (e) {
      toast.error(errorText(e, fallback));
      return;
    }
    toast.success(done);
    await reload();
  };

  const folderLabel = (folderId: number | null) => {
    const folder = folders.find((f) => f.id === folderId);
    return folder ? `thư mục "${folder.name}"` : `"Chưa xếp"`;
  };

  return (
    <div className="flex flex-col gap-6">
      <FolderBar
        folders={folders}
        selected={filter}
        totalCount={tracks?.length ?? 0}
        unfiledCount={unfiledCount}
        onSelect={setFilter}
        onCreate={async (name, level) => {
          const folder = await createFolder(name, level);
          toast.success(`Đã tạo thư mục "${folder.name}"`);
          await load();
          setFilter(folder.id);
        }}
        onUpdate={async (id, name, level) => {
          const folder = await updateFolder(id, { name, level: level || null });
          toast.success(`Đã lưu thư mục "${folder.name}"`);
          await load();
        }}
        onDelete={async (folder) => {
          const ok = window.confirm(
            `Xóa thư mục "${folder.name}"? ${folder.trackCount} bài trong thư mục vẫn được giữ lại (chuyển sang "Chưa xếp").`,
          );
          if (!ok) return;
          await act(() => deleteFolder(folder.id), `Đã xóa thư mục "${folder.name}"`, "Xóa thư mục thất bại.");
          setFilter("all");
        }}
      />

      <UploadZone
        targetLabel={selectedFolder ? `thư mục "${selectedFolder.name}"` : "Chưa xếp"}
        upload={async (file, onProgress) => {
          const track = await uploadTrack(file, { folderId: selectedFolder?.id ?? null, onProgress });
          await reload();
          if (!track.duplicate) {
            toast.success(`Đã tải lên "${track.title}"`);
            return;
          }
          // A duplicate keeps its longer note in the upload list instead of a toast.
          if (track.moved) return `Đã có trong "Chưa xếp" (bài "${track.title}"): đã chuyển vào ${selectedFolder ? `thư mục "${selectedFolder.name}"` : "thư mục này"}, không tải thêm.`;
          const where = folders.find((f) => f.id === track.folderId);
          return `Đã có trong thư viện: bài "${track.title}" (${where ? `thư mục "${where.name}"` : "Chưa xếp"}), không tải thêm.`;
        }}
      />

      <section className="flex flex-col gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          placeholder="Tìm tên bài, hoặc một câu trong lời thoại của mọi bài…"
          aria-label="Tìm bài nghe hoặc câu trong lời thoại"
          className={`${fieldClass} w-full py-2 text-base`}
        />
        {query.trim().length >= TRANSCRIPT_SEARCH_MIN && (
          <TranscriptMatches search={transcriptSearch} loading={transcriptSearch.loading} />
        )}
        {loadError && (
          <Notice>
            {loadError}{" "}
            <button type="button" className="font-semibold underline" onClick={() => void reload()}>
              Thử lại
            </button>
          </Notice>
        )}
        {!loadError && shown === null && <p className="text-ink-muted">Đang tải…</p>}
        {shown?.length === 0 && (
          <p className="text-ink-muted">
            {searching
              ? `Không có bài nào tên chứa “${query.trim()}”.`
              : filter === "all"
                ? "Chưa có bài nào. Hãy tải lên file MP3 đầu tiên."
                : "Thư mục này chưa có bài nào."}
          </p>
        )}
        {shown && shown.length > 0 && (
          <Card as="div" padding="none" className="overflow-hidden">
          <ul className="divide-y divide-line">
            {shown.map((t) => (
              <TrackRow
                key={t.id}
                track={t}
                folders={folders}
                transcript={transcripts.get(t.id)}
                dictation={dictation.get(t.id)}
                onRename={(track, title) =>
                  act(() => updateTrack(track.id, { title }), `Đã đổi tên thành "${title}"`, "Đổi tên thất bại.")
                }
                onMove={(track, folderId) =>
                  act(
                    () => updateTrack(track.id, { folderId }),
                    `Đã chuyển "${track.title}" vào ${folderLabel(folderId)}`,
                    "Chuyển thư mục thất bại.",
                  )
                }
                onDelete={async (track) => {
                  if (!window.confirm(`Xóa bài "${track.title}"? File MP3, bookmark và ghi chú của bài cũng bị xóa.`)) return;
                  await act(async () => {
                    await deleteTrack(track.id);
                    await removeSavedAudio(track).catch(() => {});
                  }, `Đã xóa bài "${track.title}"`, "Xóa thất bại.");
                }}
              />
            ))}
          </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
