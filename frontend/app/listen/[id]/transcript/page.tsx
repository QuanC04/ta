import { Suspense } from "react";
import { TranscriptWorkspace } from "@/components/transcripts/TranscriptWorkspace";
import { Page } from "@/components/ui/Page";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function TranscriptPage({ params }: PageProps<"/listen/[id]/transcript">) {
  return (
    <Page width="medium">
      <Suspense fallback={<p className="text-ink-muted">Đang tải…</p>}>
        {params.then(({ id }) => (
          <TranscriptWorkspace key={id} trackId={Number(id)} />
        ))}
      </Suspense>
    </Page>
  );
}
