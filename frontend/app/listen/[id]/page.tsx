import { Suspense } from "react";
import { ListenView } from "@/components/ListenView";
import { Page } from "@/components/ui/Page";
import { parseStartParam } from "@/lib/search";

// With Cache Components, params and searchParams are request-time data: read them inside Suspense.
// ?t=12.5 starts at that second and plays (a line found by the search).
export default function ListenPage({ params, searchParams }: PageProps<"/listen/[id]">) {
  return (
    <Page width="split">
      <Suspense fallback={<p className="text-ink-muted">Đang tải bài nghe…</p>}>
        {Promise.all([params, searchParams]).then(([{ id }, query]) => {
          const startAt = parseStartParam(query.t);
          return <ListenView key={`${id}@${startAt ?? ""}`} id={id} startAt={startAt} />;
        })}
      </Suspense>
    </Page>
  );
}
