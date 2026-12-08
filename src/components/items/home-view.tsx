"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { CaptureBox } from "@/components/capture/capture-box";
import { FeedFilters } from "@/components/items/feed-filters";
import { ItemFeed } from "@/components/items/item-feed";
import type { FeedFilters as Filters } from "@/hooks/use-items";

export function HomeView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Filters live in the URL so /app?tag=… links (from the Tags page) work.
  const typeParam = searchParams.get("type");
  const filters: Filters = {
    type: typeParam === "note" || typeParam === "link" ? typeParam : undefined,
    tagId: searchParams.get("tag") ?? undefined,
  };

  const setFilters = useCallback(
    (next: Filters) => {
      const params = new URLSearchParams();
      if (next.type) params.set("type", next.type);
      if (next.tagId) params.set("tag", next.tagId);
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname],
  );

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-8">
      <CaptureBox />
      <section aria-label="Your saves" className="flex flex-col gap-5">
        <FeedFilters filters={filters} onChange={setFilters} />
        <ItemFeed filters={filters} onClearFilters={() => setFilters({})} />
      </section>
    </div>
  );
}
