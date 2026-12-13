"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { useReviewWaiting } from "@/hooks/useReviewWaiting";
import { tabForSegment } from "./nav-items";
import { NavTabs } from "./NavTabs";

/** The section tabs with the open one marked and the review count on "Từ vựng". */
export function AppNav() {
  const segment = useSelectedLayoutSegment();
  const waiting = useReviewWaiting();
  return <NavTabs active={tabForSegment(segment)} badge={waiting ? waiting.due + waiting.fresh : 0} />;
}
