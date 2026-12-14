"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/hooks/useToast";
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
import { Card } from "./ui/Card";
import { Notice } from "./ui/Notice";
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
  const toast = useToast();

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

      <section>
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
            {filter === "all" ? "Chưa có bài nào. Hãy tải lên file MP3 đầu tiên." : "Thư mục này chưa có bài nào."}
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
                  await act(() => deleteTrack(track.id), `Đã xóa bài "${track.title}"`, "Xóa thất bại.");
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
