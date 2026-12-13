"use client";

import Link from "next/link";
import { useState } from "react";
import type { Folder } from "@/lib/api";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { fieldClass } from "../ui/field-styles";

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
        <Chip active={selected === "all"} onClick={() => onSelect("all")}>
          Tất cả <Count n={totalCount} />
        </Chip>
        {folders.map((f) => (
          <Chip key={f.id} active={selected === f.id} onClick={() => onSelect(f.id)}>
            {f.name}
            {f.level && <Badge tone={selected === f.id ? "neutral" : "honey"}>{f.level}</Badge>}
            <Count n={f.trackCount} />
          </Chip>
        ))}
        {unfiledCount > 0 && folders.length > 0 && (
          <Chip active={selected === "none"} onClick={() => onSelect("none")}>
            Chưa xếp <Count n={unfiledCount} />
          </Chip>
        )}
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="rounded-full border border-dashed border-line-strong px-3 py-1 text-sm font-semibold text-ink-muted hover:bg-surface hover:text-ink"
        >
          + Thư mục
        </button>
        {current && (
          <span className="ml-auto flex gap-1">
            <Link
              href={`/folders/${current.id}/transcripts`}
              className="inline-flex min-h-8 items-center rounded-control px-3 text-sm font-semibold text-ink underline-offset-2 hover:bg-sunken hover:underline"
            >
              Lời thoại từ PDF
            </Link>
            <Button variant="ghost" size="sm" onClick={() => setEditing(current)}>
              Sửa
            </Button>
            <Button variant="danger" size="sm" onClick={() => void onDelete(current)}>
              Xóa thư mục
            </Button>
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
      className="flex animate-fade-in flex-wrap items-end gap-2 rounded-card border border-line/70 bg-surface p-4 shadow-soft"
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
      <label className="flex flex-1 flex-col gap-1 text-sm font-semibold text-ink-muted">
        Tên thư mục
        <input
          autoFocus
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          placeholder="vd. IELTS Cambridge 18"
          className={fieldClass}
        />
      </label>
      <label className="flex w-36 flex-col gap-1 text-sm font-semibold text-ink-muted">
        Cấp độ (tùy chọn)
        <input
          value={level}
          maxLength={20}
          list="levels"
          onChange={(e) => setLevel(e.target.value)}
          placeholder="vd. B1"
          className={fieldClass}
        />
        <datalist id="levels">
          {["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </label>
      <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
        {initial ? "Lưu" : "Tạo"}
      </Button>
      <Button variant="ghost" onClick={onCancel}>
        Hủy
      </Button>
      {error && <p className="w-full text-sm text-danger-strong">{error}</p>}
    </form>
  );
}

function Count({ n }: { n: number }) {
  return <span className="tabular-nums opacity-70">{n}</span>;
}
