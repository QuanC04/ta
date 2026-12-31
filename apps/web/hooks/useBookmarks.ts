"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  type Bookmark,
  createBookmark,
  deleteBookmark,
  listBookmarks,
  updateBookmark,
} from "@/lib/api";

const byTime = (a: Bookmark, b: Bookmark) => a.timeSec - b.timeSec || a.id - b.id;

/** A track's bookmarks, kept sorted by time, with optimistic edits. */
export function useBookmarks(trackId: number) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listBookmarks(trackId)
      .then((list) => !cancelled && setBookmarks(list.sort(byTime)))
      .catch((e: unknown) => !cancelled && setError(e instanceof ApiError ? e.message : "Không tải được bookmark."));
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : "Không lưu được bookmark.");

  /** Returns the new bookmark, or null when saving failed. */
  const add = useCallback(
    async (timeSec: number): Promise<Bookmark | null> => {
      try {
        const created = await createBookmark(trackId, Math.round(timeSec * 10) / 10);
        setBookmarks((list) => [...list, created].sort(byTime));
        setError(null);
        return created;
      } catch (e) {
        fail(e);
        return null;
      }
    },
    [trackId],
  );

  const setNote = useCallback(async (id: number, note: string) => {
    setBookmarks((list) => list.map((b) => (b.id === id ? { ...b, note } : b)));
    try {
      await updateBookmark(id, { note });
      setError(null);
    } catch (e) {
      fail(e);
    }
  }, []);

  const remove = useCallback(async (id: number) => {
    let removed: Bookmark | undefined;
    setBookmarks((list) => {
      removed = list.find((b) => b.id === id);
      return list.filter((b) => b.id !== id);
    });
    try {
      await deleteBookmark(id);
    } catch (e) {
      if (removed) setBookmarks((list) => [...list, removed!].sort(byTime));
      fail(e);
    }
  }, []);

  return { bookmarks, error, add, setNote, remove };
}

export type BookmarksApi = ReturnType<typeof useBookmarks>;
