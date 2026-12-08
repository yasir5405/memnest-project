"use client";

import { X } from "lucide-react";

import { TagDot, tagTint } from "@/components/tags/tag-chip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useTags } from "@/hooks/use-tags";
import type { FeedFilters as Filters } from "@/hooks/use-items";
import { cn } from "@/lib/utils";

export function FeedFilters({ filters, onChange }: { filters: Filters; onChange: (filters: Filters) => void }) {
  const { data: tags = [] } = useTags();
  const activeTag = tags.find((t) => t.id === filters.tagId);

  return (
    <div className="flex flex-col gap-3">
      <ToggleGroup
        type="single"
        value={filters.type ?? "all"}
        onValueChange={(value) => {
          if (!value) return;
          onChange({ ...filters, type: value === "all" ? undefined : (value as "note" | "link") });
        }}
        className="w-fit rounded-full bg-muted p-1"
        aria-label="Filter by type"
      >
        {[
          ["all", "All"],
          ["note", "Notes"],
          ["link", "Links"],
        ].map(([value, label]) => (
          <ToggleGroupItem
            key={value}
            value={value!}
            className="h-7 rounded-full! px-4 text-sm data-[state=on]:bg-background data-[state=on]:shadow-xs"
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {tags.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Filter by tag">
          {activeTag && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, tagId: undefined })}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X className="size-3.5" aria-hidden /> Clear filter
            </button>
          )}
          {tags.map((tag) => {
            const active = tag.id === filters.tagId;
            return (
              <button
                key={tag.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...filters, tagId: active ? undefined : tag.id })}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-2 rounded-full border px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "font-medium text-foreground" : "border-border/80 text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
                style={active ? tagTint(tag.color, 22) : undefined}
              >
                <TagDot color={tag.color} />
                {tag.name}
                <span className="text-xs text-muted-foreground tabular-nums">{tag.count}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
