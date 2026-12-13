import Link from "next/link";
import { cx } from "@/lib/cx";
import { NAV_ITEMS, type NavKey } from "./nav-items";

interface NavTabsProps {
  /** The open section, or null while it is not known yet. */
  active: NavKey | null;
  /** Cards waiting for review, shown on the "Từ vựng" tab when above zero. */
  badge?: number;
}

/** Pill tabs for the main sections: the open one is raised out of a sunken track. */
export function NavTabs({ active, badge = 0 }: NavTabsProps) {
  return (
    <header className="flex justify-center px-4 pt-4 sm:pt-6">
      <nav aria-label="Mục chính" className="inline-flex rounded-full bg-sunken p-1 shadow-well">
        {NAV_ITEMS.map((item) => {
          const current = item.key === active;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={current ? "true" : undefined}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold sm:px-5",
                current ? "bg-surface text-ink shadow-soft" : "text-ink-muted hover:text-ink",
              )}
            >
              {item.label}
              {item.key === "vocab" && badge > 0 && (
                <span className="min-w-5 rounded-full bg-accent px-1.5 text-center text-xs leading-5 font-bold text-on-accent tabular-nums">
                  {badge}
                  <span className="sr-only"> thẻ chờ ôn</span>
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
