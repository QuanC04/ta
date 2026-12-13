import { Suspense } from "react";
import { ReviewSession } from "@/components/vocab/ReviewSession";
import { Page } from "@/components/ui/Page";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function DeckReviewPage({ params }: PageProps<"/vocab/[id]/review">) {
  return (
    <Page width="narrow">
      <Suspense fallback={<p className="text-ink-muted">Đang tải…</p>}>
        {params.then(({ id }) => (
          <ReviewSession key={id} deckId={Number(id)} />
        ))}
      </Suspense>
    </Page>
  );
}
