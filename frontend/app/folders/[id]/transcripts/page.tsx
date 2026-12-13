import { Suspense } from "react";
import { FolderTranscripts } from "@/components/transcripts/FolderTranscripts";
import { Page } from "@/components/ui/Page";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function FolderTranscriptsPage({ params }: PageProps<"/folders/[id]/transcripts">) {
  return (
    <Page width="medium">
      <Suspense fallback={<p className="text-ink-muted">Đang tải…</p>}>
        {params.then(({ id }) => (
          <FolderTranscripts key={id} folderId={Number(id)} />
        ))}
      </Suspense>
    </Page>
  );
}
