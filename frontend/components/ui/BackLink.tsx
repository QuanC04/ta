import Link from "next/link";

/** "← …" link back to a parent page. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 self-start rounded-full px-3 py-1 text-sm font-semibold text-ink-muted hover:bg-surface hover:text-ink"
    >
      <span aria-hidden>←</span> {children}
    </Link>
  );
}
