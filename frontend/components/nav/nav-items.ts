/** The app's main sections, shown as tabs at the top of every page. */
export type NavKey = "listen" | "vocab" | "stats";

export interface NavItem {
  key: NavKey;
  href: string;
  label: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { key: "listen", href: "/", label: "Nghe" },
  { key: "vocab", href: "/vocab", label: "Từ vựng" },
  { key: "stats", href: "/stats", label: "Thống kê" },
];

/** First URL segment → section; the listening pages (/listen, /folders) belong to "Nghe". */
const SEGMENT_TABS: Record<string, NavKey> = {
  listen: "listen",
  folders: "listen",
  vocab: "vocab",
  stats: "stats",
};

export function tabForSegment(segment: string | null): NavKey | null {
  if (segment === null) return "listen";
  return SEGMENT_TABS[segment] ?? null;
}
