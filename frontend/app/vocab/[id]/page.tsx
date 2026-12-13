import { Suspense } from "react";
import { DeckView } from "@/components/vocab/DeckView";
import { Page } from "@/components/ui/Page";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function DeckPage({ params }: PageProps<"/vocab/[id]">) {
  return (
    <Page width="default">
      <Suspense fallback={<p className="text-ink-muted">Đang tải…</p>}>
        {params.then(({ id }) => (
          <DeckView key={id} deckId={Number(id)} />
        ))}
      </Suspense>
    </Page>
  );
}
