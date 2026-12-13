"use client";

import Link from "next/link";
import { useState } from "react";
import type { Folder } from "@/lib/api";

/** "all", "none" (tracks without a folder) or a folder id. */
export type FolderFilter = "all" | "none" | number;

interface FolderBarProps {
  folders: Folder[];
  selected: FolderFilter;
  totalCount: number;
  unfiledCount: number;
  onSelect: (filter: FolderFilter) => void;
  onCreate: (name: string, level: string) => Promise<void>;
  onUpdate: (id: number, name: string, level: string) => Promise<void>;
  onDelete: (folder: Folder) => Promise<void>;
}

export function FolderBar(props: FolderBarProps) {
  const { folders, selected, totalCount, unfiledCount, onSelect, onCreate, onUpdate, onDelete } = props;
  const [editing, setEditing] = useState<"new" | Folder | null>(null);
  const current = typeof selected === "number" ? folders.find((f) => f.id === selected) : undefined;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <FilterChip active={selected === "all"} onClick={() => onSelect("all")}>
          Tất cả <Count n={totalCount} />
        </FilterChip>
        {folders.map((f) => (
          <FilterChip key={f.id} active={selected === f.id} onClick={() => onSelect(f.id)}>
            {f.name}
            {f.level && (
              <span className="rounded bg-amber-100 px-1 text-xs font-medium text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                {f.level}
              </span>
            )}
            <Count n={f.trackCount} />
          </FilterChip>
        ))}
        {unfiledCount > 0 && folders.length > 0 && (
          <FilterChip active={selected === "none"} onClick={() => onSelect("none")}>
            Chưa xếp <Count n={unfiledCount} />
          </FilterChip>
        )}
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="rounded-full border border-dashed border-zinc-300 px-3 py-1 text-sm text-zinc-600 hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-700 dark:text-zinc-400"
        >
          + Thư mục
        </button>
        {current && (
          <span className="ml-auto flex gap-1 text-sm">
            <Link
              href={`/folders/${current.id}/transcripts`}
              className="rounded px-2 py-1 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950"
            >
              Lời thoại từ PDF
            </Link>
            <button type="button" className="rounded px-2 py-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => setEditing(current)}>
              Sửa
            </button>
            <button
              type="button"
              className="rounded px-2 py-1 text-zinc-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
              onClick={() => void onDelete(current)}
            >
              Xóa thư mục
            </button>
          </span>
        )}
      </div>

      {editing && (
        <FolderForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? undefined : editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (name, level) => {
            if (editing === "new") await onCreate(name, level);
            else await onUpdate(editing.id, name, level);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function FolderForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: Folder;
  onSubmit: (name: string, level: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [level, setLevel] = useState(initial?.level ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        try {
          await onSubmit(name.trim(), level.trim());
        } catch (err) {
          setError(err instanceof Error ? err.message : "Lưu thất bại.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="flex flex-1 flex-col gap-1 text-sm">
        Tên thư mục
        <input
          autoFocus
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          placeholder="vd. IELTS Cambridge 18"
          className="rounded-lg border border-zinc-300 bg-transparent px-2 py-1.5 dark:border-zinc-700"
        />
      </label>
      <label className="flex w-36 flex-col gap-1 text-sm">
        Cấp độ (tùy chọn)
        <input
          value={level}
          maxLength={20}
          list="levels"
          onChange={(e) => setLevel(e.target.value)}
          placeholder="vd. B1"
          className="rounded-lg border border-zinc-300 bg-transparent px-2 py-1.5 dark:border-zinc-700"
        />
        <datalist id="levels">
          {["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </label>
      <button
        type="submit"
        disabled={busy || !name.trim()}
        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
      >
        {initial ? "Lưu" : "Tạo"}
      </button>
      <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-sm text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
        Hủy
      </button>
      {error && <p className="w-full text-sm text-red-600">{error}</p>}
    </form>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition ${
        active
          ? "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-500"
          : "border-zinc-200 bg-white hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
      }`}
    >
      {children}
    </button>
  );
}

function Count({ n }: { n: number }) {
  return <span className="tabular-nums opacity-60">{n}</span>;
}
