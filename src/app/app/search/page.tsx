import type { Metadata } from "next";
import { Suspense } from "react";

import { FeedSkeleton } from "@/components/items/item-feed";
import { SearchView } from "@/components/search/search-view";

export const metadata: Metadata = { title: "Search & Ask" };

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[720px]">
          <FeedSkeleton count={2} />
        </div>
      }
    >
      <SearchView />
    </Suspense>
  );
}
