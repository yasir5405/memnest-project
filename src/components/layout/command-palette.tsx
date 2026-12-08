"use client";

import { FileText, Home, Link2, Search, Settings, Sparkles, Tags } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useRecentItems } from "@/hooks/use-items";
import { displayTitle } from "@/lib/utils";

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { data: items = [], isLoading } = useRecentItems(open);

  const go = (href: string) => {
    onOpenChange(false);
    setQuery("");
    router.push(href);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Jump to a save" description="Search your saves by title">
      <Command loop>
        <CommandInput placeholder="Jump to a save, or search everything…" value={query} onValueChange={setQuery} />
        <CommandList>
          <CommandEmpty>{isLoading ? "Looking through your nest…" : "No titles match. Press Enter on Search below."}</CommandEmpty>
          {query.trim() && (
            <CommandGroup heading="Search">
              <CommandItem value={`search ${query}`} onSelect={() => go(`/app/search?q=${encodeURIComponent(query.trim())}`)}>
                <Search /> Search everything for “{query.trim()}”
              </CommandItem>
              <CommandItem value={`ask ${query}`} onSelect={() => go(`/app/search?mode=ask&q=${encodeURIComponent(query.trim())}`)}>
                <Sparkles /> Ask your nest “{query.trim()}”
              </CommandItem>
            </CommandGroup>
          )}
          {items.length > 0 && (
            <CommandGroup heading="Saves">
              {items.map((item) => {
                const title = displayTitle(item);
                return (
                  <CommandItem
                    key={item.id}
                    value={`${title} ${item.siteName ?? ""} ${item.id}`}
                    onSelect={() => go(`/app/items/${item.id}`)}
                  >
                    {item.type === "note" ? <FileText /> : <Link2 />}
                    <span className="truncate">{title}</span>
                    {item.siteName && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{item.siteName}</span>}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          )}
          <CommandSeparator />
          <CommandGroup heading="Go to">
            <CommandItem onSelect={() => go("/app")}>
              <Home /> Home
            </CommandItem>
            <CommandItem onSelect={() => go("/app/search")}>
              <Search /> Search & Ask
            </CommandItem>
            <CommandItem onSelect={() => go("/app/tags")}>
              <Tags /> Tags
            </CommandItem>
            <CommandItem onSelect={() => go("/app/settings")}>
              <Settings /> Settings
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
