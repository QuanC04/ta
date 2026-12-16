import type { DictationProgress } from "@/lib/api";
import { Badge } from "../ui/Badge";

/** "Đã chép xong" once every line was typed, else "Chép 5/20"; with the lines to practise again. */
export function DictationBadge({ progress }: { progress: DictationProgress }) {
  const finished = progress.lines > 0 && progress.done >= progress.lines;
  const title =
    progress.weak > 0
      ? `${progress.weak} câu lần gần nhất chưa đúng hết: mở bài, chọn Nghe chép, bấm “Luyện lại câu hay sai”.`
      : undefined;
  return (
    <Badge tone={finished ? (progress.weak > 0 ? "honey" : "success") : "neutral"} className="cursor-default">
      <span title={title}>
        {finished ? "✓ Đã chép xong" : `Chép ${progress.done}/${progress.lines}`}
        {progress.weak > 0 && ` · ${progress.weak} câu sai`}
      </span>
    </Badge>
  );
}
