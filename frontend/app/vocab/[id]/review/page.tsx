import { Suspense } from "react";
import { ReviewSession } from "@/components/vocab/ReviewSession";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function DeckReviewPage({ params }: PageProps<"/vocab/[id]/review">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-zinc-500">Đang tải…</p>}>
        {params.then(({ id }) => (
          <ReviewSession key={id} deckId={Number(id)} />
        ))}
      </Suspense>
    </main>
  );
}
