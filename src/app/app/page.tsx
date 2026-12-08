import type { Metadata } from "next";
import { Suspense } from "react";

import { HomeView } from "@/components/items/home-view";
import { FeedSkeleton } from "@/components/items/item-feed";

export const metadata: Metadata = { title: "Home" };

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[720px]">
          <FeedSkeleton />
        </div>
      }
    >
      <HomeView />
    </Suspense>
  );
}
