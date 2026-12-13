"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  createFolder,
  deleteFolder,
  deleteTrack,
  type Folder,
  listFolders,
  listTracks,
  listTranscriptSummaries,
  type Track,
  type TranscriptSummary,
  updateFolder,
  updateTrack,
  uploadTrack,
} from "@/lib/api";
import { byTitle } from "@/lib/sort";
import { FolderBar, type FolderFilter } from "./library/FolderBar";
import { TrackRow } from "./library/TrackRow";
import { UploadZone } from "./library/UploadZone";

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

export function TrackLibrary() {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [transcripts, setTranscripts] = useState<Map<number, TranscriptSummary>>(new Map());
  const [filter, setFilter] = useState<FolderFilter>("all");
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [t, f, s] = await Promise.all([listTracks(), listFolders(), listTranscriptSummaries()]);
    setTracks(t);
    setFolders(f);
    setTranscripts(new Map(s.map((x) => [x.trackId, x])));
    setLoadError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTracks(), listFolders(), listTranscriptSummaries()])
      .then(([t, f, s]) => {
        if (cancelled) return;
        setTracks(t);
        setFolders(f);
        setTranscripts(new Map(s.map((x) => [x.trackId, x])));
      })
      .catch((e: unknown) => !cancelled && setLoadError(errorText(e, "Có lỗi xảy ra.")));
    return () => {
      cancelled = true;
    };
  }, []);

  const reload = () => load().catch((e: unknown) => setLoadError(errorText(e, "Có lỗi xảy ra.")));

  const shown = useMemo(() => {
    if (!tracks) return null;
    if (filter === "all") return tracks; // newest first, as the API returns them
    const folderId = filter === "none" ? null : filter;
    return tracks.filter((t) => t.folderId === folderId).sort(byTitle); // playlist order
  }, [tracks, filter]);

  const selectedFolder = typeof filter === "number" ? folders.find((f) => f.id === filter) : undefined;
  const unfiledCount = tracks?.filter((t) => t.folderId === null).length ?? 0;

  const act = async (action: () => Promise<unknown>, fallback: string) => {
    try {
      await action();
      await load();
    } catch (e) {
      window.alert(errorText(e, fallback));
    }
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
          await load();
          setFilter(folder.id);
        }}
        onUpdate={async (id, name, level) => {
          await updateFolder(id, { name, level: level || null });
          await load();
        }}
        onDelete={async (folder) => {
          const ok = window.confirm(
            `Xóa thư mục "${folder.name}"? ${folder.trackCount} bài trong thư mục vẫn được giữ lại (chuyển sang "Chưa xếp").`,
          );
          if (!ok) return;
          await act(() => deleteFolder(folder.id), "Xóa thư mục thất bại.");
          setFilter("all");
        }}
      />

      <UploadZone
        targetLabel={selectedFolder ? `thư mục "${selectedFolder.name}"` : "Chưa xếp"}
        upload={async (file, onProgress) => {
          await uploadTrack(file, { folderId: selectedFolder?.id ?? null, onProgress });
          await reload();
        }}
      />

      <section>
        {loadError && (
          <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {loadError}{" "}
            <button type="button" className="font-medium underline" onClick={() => void reload()}>
              Thử lại
            </button>
          </div>
        )}
        {!loadError && shown === null && <p className="text-zinc-500">Đang tải…</p>}
        {shown?.length === 0 && (
          <p className="text-zinc-500">
            {filter === "all" ? "Chưa có bài nào. Hãy tải lên file MP3 đầu tiên." : "Thư mục này chưa có bài nào."}
          </p>
        )}
        {shown && shown.length > 0 && (
          <ul className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {shown.map((t) => (
              <TrackRow
                key={t.id}
                track={t}
                folders={folders}
                transcript={transcripts.get(t.id)}
                onRename={(track, title) => act(() => updateTrack(track.id, { title }), "Đổi tên thất bại.")}
                onMove={(track, folderId) => act(() => updateTrack(track.id, { folderId }), "Chuyển thư mục thất bại.")}
                onDelete={async (track) => {
                  if (!window.confirm(`Xóa bài "${track.title}"? File MP3, bookmark và ghi chú của bài cũng bị xóa.`)) return;
                  await act(() => deleteTrack(track.id), "Xóa thất bại.");
                }}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
