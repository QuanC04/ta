import { Suspense } from "react";
import { DeckView } from "@/components/vocab/DeckView";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function DeckPage({ params }: PageProps<"/vocab/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-zinc-500">Đang tải…</p>}>
        {params.then(({ id }) => (
          <DeckView key={id} deckId={Number(id)} />
        ))}
      </Suspense>
    </main>
  );
}
