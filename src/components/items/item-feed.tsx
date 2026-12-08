"use client";

import { useEffect, useRef } from "react";

import { ItemCard } from "@/components/items/item-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useItemsFeed, type FeedFilters } from "@/hooks/use-items";

export function FeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-label="Loading your nest" role="status">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-5">
          {i === 1 && <Skeleton className="aspect-video w-full rounded-xl" />}
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border px-6 py-16 text-center">
      <h2 className="font-serif text-3xl">{title}</h2>
      <p className="max-w-sm text-[15px] leading-relaxed text-muted-foreground">{body}</p>
      {children}
    </div>
  );
}

export function ItemFeed({ filters, onClearFilters }: { filters: FeedFilters; onClearFilters: () => void }) {
  const feed = useItemsFeed(filters);
  const sentinel = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;

  // Infinite scroll: load the next page as the end comes into view.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (feed.isPending) return <FeedSkeleton />;

  if (feed.isError) {
    return (
      <EmptyState title="We couldn't open your nest." body={feed.error.message}>
        <Button variant="outline" className="rounded-full" onClick={() => void feed.refetch()} disabled={feed.isRefetching}>
          {feed.isRefetching && <Spinner />}
          Try again
        </Button>
      </EmptyState>
    );
  }

  const items = feed.data.pages.flatMap((page) => page.items);
  const filtered = Boolean(filters.type || filters.tagId);

  if (items.length === 0) {
    return filtered ? (
      <EmptyState title="Nothing here yet." body="No saves match this filter.">
        <Button variant="outline" className="rounded-full" onClick={onClearFilters}>
          Show everything
        </Button>
      </EmptyState>
    ) : (
      <EmptyState title="Nothing in your nest yet." body="Write a thought or paste a link above. We'll take it from there." />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {items.map((item) => (
        <ItemCard key={item.id} item={item} />
      ))}
      <div ref={sentinel} aria-hidden className="h-1" />
      {isFetchingNextPage && (
        <div className="flex justify-center py-4 text-muted-foreground">
          <Spinner />
        </div>
      )}
      {hasNextPage && !isFetchingNextPage && (
        <Button variant="ghost" className="mx-auto rounded-full text-muted-foreground" onClick={() => void fetchNextPage()}>
          Load more
        </Button>
      )}
    </div>
  );
}
