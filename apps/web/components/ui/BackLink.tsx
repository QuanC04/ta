import Link from "next/link";

/** "← …" link back to a parent page. */
export function BackLink({ href, children, onBack }: { href: string; children: React.ReactNode; onBack?: () => void }) {
  return (
    <Link
      href={href}
      prefetch={onBack ? false : null}
      onNavigate={onBack ? (event) => {
        event.preventDefault();
        onBack();
      } : undefined}
      className="inline-flex items-center gap-1 self-start rounded-full px-3 py-1 text-sm font-semibold text-ink-muted hover:bg-surface hover:text-ink"
    >
      <span aria-hidden>←</span> {children}
    </Link>
  );
}
