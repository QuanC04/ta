import { Suspense } from "react";
import { ListenView } from "@/components/ListenView";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function ListenPage({ params }: PageProps<"/listen/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="text-zinc-500">Đang tải bài nghe…</p>}>
        {params.then(({ id }) => (
          <ListenView key={id} id={id} />
        ))}
      </Suspense>
    </main>
  );
}
