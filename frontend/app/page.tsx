import { StatsBadge } from "@/components/stats/StatsBadge";
import { TrackLibrary } from "@/components/TrackLibrary";
import { VocabBadge } from "@/components/vocab/VocabBadge";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">Luyện nghe tiếng Anh</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Tải file MP3 lên rồi nghe. Bấm <kbd className="rounded border px-1 font-mono text-sm">Ctrl</kbd> để lùi 2
          giây.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <StatsBadge />
          <VocabBadge />
        </div>
      </header>
      <TrackLibrary />
    </main>
  );
}
