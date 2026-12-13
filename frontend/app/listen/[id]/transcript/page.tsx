import { Suspense } from "react";
import { TranscriptWorkspace } from "@/components/transcripts/TranscriptWorkspace";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function TranscriptPage({ params }: PageProps<"/listen/[id]/transcript">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-zinc-500">Đang tải…</p>}>
        {params.then(({ id }) => (
          <TranscriptWorkspace key={id} trackId={Number(id)} />
        ))}
      </Suspense>
    </main>
  );
}
