import { Suspense } from "react";
import { ListenView } from "@/components/ListenView";
import { Page } from "@/components/ui/Page";

// With Cache Components, params are request-time data: read them inside Suspense.
export default function ListenPage({ params }: PageProps<"/listen/[id]">) {
  return (
    <Page width="default">
      <Suspense fallback={<p className="text-ink-muted">Đang tải bài nghe…</p>}>
        {params.then(({ id }) => (
          <ListenView key={id} id={id} />
        ))}
      </Suspense>
    </Page>
  );
}
