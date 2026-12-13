import { Suspense } from "react";
import { FolderTranscripts } from "@/components/transcripts/FolderTranscripts";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function FolderTranscriptsPage({ params }: PageProps<"/folders/[id]/transcripts">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-zinc-500">Đang tải…</p>}>
        {params.then(({ id }) => (
          <FolderTranscripts key={id} folderId={Number(id)} />
        ))}
      </Suspense>
    </main>
  );
}
