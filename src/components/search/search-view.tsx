"use client";

import { ArrowUp, Search, Sparkles, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { FeedFilters } from "@/components/items/feed-filters";
import { ItemCard } from "@/components/items/item-card";
import { EmptyState, FeedSkeleton } from "@/components/items/item-feed";
import { AskPanel } from "@/components/search/ask-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAsk } from "@/hooks/use-ask";
import { useRecentItems, type FeedFilters as Filters } from "@/hooks/use-items";
import { useDebouncedValue, useSearch, useStatus } from "@/hooks/use-search";
import { MESSAGES } from "@/lib/messages";
import { cn, displayTitle } from "@/lib/utils";

type Mode = "search" | "ask";

function queryTerms(q: string) {
  return q
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2);
}

export function SearchView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const mode: Mode = params.get("mode") === "ask" ? "ask" : "search";
  const urlQuery = params.get("q") ?? "";

  const [text, setText] = useState(urlQuery);
  const [filters, setFilters] = useState<Filters>({});
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const status = useStatus();
  const aiEnabled = status.data?.ai ?? true;
  const { turns, ask, pending: asking } = useAsk();
  const recent = useRecentItems();

  const setUrl = (next: { mode?: Mode; q?: string }) => {
    const search = new URLSearchParams();
    const m = next.mode ?? mode;
    const q = next.q ?? text;
    if (m === "ask") search.set("mode", "ask");
    if (q.trim()) search.set("q", q.trim());
    const query = search.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  // Search mode: debounce typing (400ms) into the URL and the query.
  const debounced = useDebouncedValue(text, 400);
  const [committed, setCommitted] = useState(mode === "search" ? urlQuery : "");
  const [prevDebounced, setPrevDebounced] = useState(debounced);
  if (debounced !== prevDebounced) {
    setPrevDebounced(debounced);
    if (mode === "search") setCommitted(debounced);
  }
  useEffect(() => {
    if (mode === "search" && debounced.trim() !== urlQuery.trim()) setUrl({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [debounced, mode]);

  const search = useSearch({ q: mode === "search" ? committed : "", type: filters.type, tagId: filters.tagId });
  const terms = useMemo(() => queryTerms(committed), [committed]);

  // Ask mode: a shared/refreshed ?mode=ask&q=… link asks once on load.
  const askedFromUrl = useRef(false);
  useEffect(() => {
    if (mode === "ask" && urlQuery.trim() && !askedFromUrl.current && aiEnabled && status.isSuccess) {
      askedFromUrl.current = true;
      void ask(urlQuery.trim());
      setText("");
    }
  }, [mode, urlQuery, aiEnabled, status.isSuccess, ask]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [mode]);

  const examples = useMemo(() => {
    const titles = (recent.data ?? []).map((item) => displayTitle(item)).filter((t) => t.length > 3);
    return [...new Set(titles)].slice(0, 3).map((t) => (t.split(" ").length > 6 ? t.split(" ").slice(0, 6).join(" ") : t));
  }, [recent.data]);

  const submit = () => {
    const q = text.trim();
    if (!q) return;
    if (mode === "search") {
      setCommitted(q);
      setUrl({ q });
    } else {
      if (!aiEnabled || asking) return;
      askedFromUrl.current = true;
      void ask(q);
      setUrl({ q });
      setText("");
    }
  };

  const switchMode = (next: Mode, q?: string) => {
    askedFromUrl.current = true;
    const value = q ?? text;
    setText(value);
    if (next === "search") setCommitted(value);
    setUrl({ mode: next, q: value });
  };

  const keywordOnly = !aiEnabled || search.data?.mode === "keyword";

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-serif text-4xl sm:text-5xl">{mode === "search" ? "Find it again." : "Ask your nest."}</h1>
        <Tabs value={mode} onValueChange={(v) => switchMode(v as Mode)}>
          <TabsList className="rounded-full">
            <TabsTrigger value="search" className="rounded-full px-4">
              <Search /> Search
            </TabsTrigger>
            <TabsTrigger value="ask" className="rounded-full px-4">
              <Sparkles /> Ask
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-start gap-2 rounded-3xl border border-border/70 bg-card py-2 pr-2 pl-5 transition-colors focus-within:border-ring/40"
      >
        <label htmlFor="search-input" className="sr-only">
          {mode === "search" ? "Search your saves" : "Ask a question about your saves"}
        </label>
        <textarea
          id="search-input"
          ref={inputRef}
          rows={1}
          value={text}
          maxLength={mode === "ask" ? 1000 : 500}
          onChange={(e) => setText(e.target.value.replace(/\n/g, " "))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={mode === "search" ? "Something I wrote about…" : "What was that link about…"}
          className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none border-0 bg-transparent py-2 text-[17px] leading-normal outline-none placeholder:text-muted-foreground/80"
          disabled={mode === "ask" && !aiEnabled}
        />
        {text && mode === "search" && (
          <Button type="button" variant="ghost" size="icon" className="mt-1 rounded-full" aria-label="Clear search" onClick={() => setText("")}>
            <X />
          </Button>
        )}
        <Button
          type="submit"
          size="icon-lg"
          className="mt-0.5 rounded-full"
          aria-label={mode === "search" ? "Search" : "Ask"}
          disabled={!text.trim() || (mode === "ask" && (!aiEnabled || asking))}
        >
          {(mode === "search" && search.isFetching) || (mode === "ask" && asking) ? <Spinner /> : <ArrowUp />}
        </Button>
      </form>

      {mode === "search" ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            {keywordOnly && (
              <Badge variant="outline" className="rounded-full font-normal text-muted-foreground">
                {MESSAGES.search.keywordOnly}
              </Badge>
            )}
          </div>
          <FeedFilters filters={filters} onChange={setFilters} />
          {!committed.trim() ? (
            <EmptyState title="Search by meaning." body="Describe what you remember, even loosely. We'll match the words and the idea.">
              {examples.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {examples.map((example) => (
                    <Button
                      key={example}
                      variant="outline"
                      size="sm"
                      className="h-auto rounded-full py-1.5 whitespace-normal"
                      onClick={() => {
                        setText(example);
                        setCommitted(example);
                        setUrl({ q: example });
                      }}
                    >
                      {example}
                    </Button>
                  ))}
                </div>
              )}
            </EmptyState>
          ) : search.isPending ? (
            <FeedSkeleton count={2} />
          ) : search.isError ? (
            <EmptyState title="Search hit a snag." body={search.error.message}>
              <Button variant="outline" className="rounded-full" onClick={() => void search.refetch()}>
                Try again
              </Button>
            </EmptyState>
          ) : search.data.results.length === 0 ? (
            <EmptyState
              title="Nothing turned up."
              body={keywordOnly ? "Try different words. With AI on, we'd also match by meaning." : "Try describing it another way."}
            />
          ) : (
            <div className={cn("flex flex-col gap-4 transition-opacity", search.isPlaceholderData && "opacity-60")}>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {search.data.results.length} {search.data.results.length === 1 ? "save" : "saves"} found
              </p>
              {search.data.results.map((result) => (
                <ItemCard key={result.id} item={result} snippet={result.snippet} matchType={result.matchType} highlightTerms={terms} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <AskPanel
          aiEnabled={aiEnabled}
          turns={turns}
          examples={examples.map((e) => `What did I save about ${e.toLowerCase()}?`)}
          onExample={(q) => {
            askedFromUrl.current = true;
            void ask(q);
            setUrl({ q });
          }}
          onTrySearch={(q) => switchMode("search", q)}
        />
      )}
    </div>
  );
}
