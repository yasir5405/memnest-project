"use client";

import { FileText, KeyRound, Link2, Search, Sparkles } from "lucide-react";
import Link from "next/link";

import { AnswerText } from "@/components/search/answer-text";
import { EmptyState } from "@/components/items/item-feed";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { AskTurn } from "@/hooks/use-ask";
import { MESSAGES } from "@/lib/messages";
import type { AskSource } from "@/lib/types";

function SourceCard({ source }: { source: AskSource }) {
  return (
    <Link
      href={`/app/items/${source.itemId}`}
      className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-3.5 outline-none transition-colors hover:border-border focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-secondary-foreground">
          {source.n}
        </span>
        {source.type === "note" ? <FileText className="size-3.5" aria-hidden /> : <Link2 className="size-3.5" aria-hidden />}
        <span className="truncate">{source.type === "note" ? "Note" : (source.siteName ?? "Link")}</span>
      </span>
      <span className="line-clamp-1 font-serif text-lg leading-snug">{source.title}</span>
      <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{source.snippet}</span>
    </Link>
  );
}

function Turn({ turn, onTrySearch }: { turn: AskTurn; onTrySearch: (q: string) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="ml-auto max-w-[85%] rounded-3xl rounded-br-lg bg-secondary px-4 py-2.5 text-[15px] text-secondary-foreground">
        {turn.question}
      </div>

      {turn.status === "retrieving" && (
        <div className="flex flex-col gap-2" role="status" aria-label="Looking through your nest">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="size-4 animate-pulse motion-reduce:animate-none" aria-hidden /> Looking through your nest…
          </p>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      )}

      {turn.status === "error" && (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {turn.error}
        </p>
      )}

      {(turn.status === "streaming" || turn.status === "done") && (
        <div className="flex flex-col gap-4">
          {turn.notFound ? (
            <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-border px-5 py-4">
              <p className="font-serif text-2xl">{MESSAGES.ask.notFound}</p>
              <p className="text-sm text-muted-foreground">Try Search to see what&apos;s close, or save something about it first.</p>
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => onTrySearch(turn.question)}>
                <Search /> Try Search instead
              </Button>
            </div>
          ) : turn.answer ? (
            <div aria-live="polite">
              <AnswerText text={turn.answer} sources={turn.sources} />
              {turn.status === "streaming" && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-foreground/50 align-middle" aria-hidden />}
            </div>
          ) : (
            <div className="flex flex-col gap-2" role="status" aria-label="Writing an answer">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/5" />
            </div>
          )}

          {turn.sources.length > 0 && !turn.notFound && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">From your nest</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {turn.sources.map((source) => (
                  <SourceCard key={source.n} source={source} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AskPanel({
  aiEnabled,
  turns,
  onTrySearch,
  onExample,
  examples,
}: {
  aiEnabled: boolean;
  turns: AskTurn[];
  onTrySearch: (q: string) => void;
  onExample: (q: string) => void;
  examples: string[];
}) {
  if (!aiEnabled) {
    return (
      <EmptyState
        title="Ask is resting."
        body="Ask writes answers from your saves using Gemini. Add a GEMINI_API_KEY to the server's environment to turn it on. Search still works with keywords."
      >
        <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
          <KeyRound className="size-3.5" aria-hidden /> AI off
        </span>
      </EmptyState>
    );
  }

  if (turns.length === 0) {
    return (
      <div className="flex flex-col gap-4 px-1 pt-2">
        <p className="text-[15px] text-muted-foreground">
          Ask a question and get an answer written only from what you&apos;ve saved, with links back to each source.
        </p>
        {examples.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {examples.map((example) => (
              <Button key={example} variant="outline" size="sm" className="h-auto rounded-full py-1.5 whitespace-normal text-left" onClick={() => onExample(example)}>
                {example}
              </Button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      {turns.map((turn) => (
        <Turn key={turn.id} turn={turn} onTrySearch={onTrySearch} />
      ))}
    </div>
  );
}
