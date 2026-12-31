import { ResumeCard } from "@/components/home/ResumeCard";
import { TodayCard } from "@/components/home/TodayCard";
import { TrackLibrary } from "@/components/TrackLibrary";
import { Kbd } from "@/components/ui/Kbd";
import { Page } from "@/components/ui/Page";
import { CTRL_REWIND_SEC } from "@/lib/shortcuts";

export default function Home() {
  return (
    <Page width="medium">
      <p className="text-ink-muted">
        Tải file MP3 lên rồi nghe. Bấm <Kbd>Ctrl</Kbd> để lùi {CTRL_REWIND_SEC} giây hoặc nghe lại từ đầu đoạn trong Nghe chép.
      </p>

      {/* Summary: one column on narrow screens; the resume card is the big one. */}
      <section className="grid gap-4 md:grid-cols-[1.4fr_1fr]" aria-label="Tóm tắt hôm nay">
        <ResumeCard />
        <TodayCard />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="library-title">
        <h2 id="library-title" className="font-heading text-2xl font-semibold">
          Thư viện bài nghe
        </h2>
        <TrackLibrary />
      </section>
    </Page>
  );
}
