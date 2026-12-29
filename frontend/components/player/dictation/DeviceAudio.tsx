import { useState } from "react";
import type { TrackAudio } from "@/lib/track-audio";

export function DeviceAudio({ source, hidden }: { source: TrackAudio; hidden: boolean }) {
  const [saved, setSaved] = useState(source.saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function toggle() {
    setBusy(true);
    setError(false);
    try {
      await source.keep(!saved);
      setSaved(!saved);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div hidden={hidden} className="text-sm text-ink-muted">
      <label className="inline-flex items-center gap-2">
        <input type="checkbox" checked={saved} disabled={busy} onChange={toggle} />
        Giữ MP3 trên thiết bị
      </label>
      <p role="status" className="text-xs">
        {error ? (saved ? "Chưa xóa được bản lưu." : "Không lưu được MP3. Hãy kiểm tra dung lượng thiết bị.")
          : busy ? "Đang cập nhật…"
          : saved ? "Đã lưu bài này trong trình duyệt. Bỏ chọn để xóa bản lưu."
          : "Lần sau có thể nghe tiếp mà không tải lại MP3. Chỉ bật trên thiết bị riêng."}
      </p>
    </div>
  );
}
