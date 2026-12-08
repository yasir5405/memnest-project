"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { AlertTriangle, FileText, Pin, RotateCw } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { ItemMenu } from "@/components/items/item-actions";
import { Favicon, Thumbnail, XLogo } from "@/components/items/item-visuals";
import { TagChip } from "@/components/tags/tag-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { isWorking, useReprocessItem } from "@/hooks/use-items";
import type { ItemDTO, MatchType } from "@/lib/types";
import { cn, displayTitle } from "@/lib/utils";

export function relativeDate(iso: string): string {
  const date = new Date(iso);
  if (Date.now() - date.getTime() < 45_000) return "just now";
  return formatDistanceToNowStrict(date, { addSuffix: true });
}

const MATCH_LABEL: Record<MatchType, string> = {
  keyword: "Matched words",
  semantic: "Matched meaning",
  both: "Matched words & meaning",
};

/** Wraps query terms in <mark> for keyword matches. */
function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const usable = terms.filter((t) => t.length >= 2).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!usable.length) return <>{text}</>;
  const pattern = new RegExp(`(${usable.join("|")})`, "gi");
  return (
    <>
      {text.split(pattern).map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-secondary px-0.5 text-secondary-foreground">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function StatusLine({ item }: { item: ItemDTO }) {
  const reprocess = useReprocessItem();
  if (isWorking(item)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/60 motion-reduce:animate-none" />
          <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
        </span>
        Filing…
      </span>
    );
  }
  if (item.status === "failed") {
    return (
      <span className="relative z-10 inline-flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <AlertTriangle className="size-3.5 text-destructive" aria-hidden />
        <span>{item.processingError ?? "We couldn't finish filing this."}</span>
        <Button
          variant="outline"
          size="xs"
          className="rounded-full"
          disabled={reprocess.isPending}
          onClick={() =>
            reprocess.mutate(item.id, {
              onSuccess: ({ message }) => toast.success(message),
              onError: (error) => toast.error(error.message),
            })
          }
        >
          {reprocess.isPending ? <Spinner className="size-3" /> : <RotateCw />}
          Retry
        </Button>
      </span>
    );
  }
  return null;
}

export function ItemCard({
  item,
  snippet,
  matchType,
  highlightTerms,
  compact = false,
}: {
  item: ItemDTO;
  snippet?: string;
  matchType?: MatchType;
  highlightTerms?: string[];
  compact?: boolean;
}) {
  const optimistic = item.id.startsWith("optimistic-");
  const title = displayTitle(item);
  const working = isWorking(item);
  const body = snippet ?? item.excerpt;
  const isTweet = item.mediaType === "tweet";
  const showThumb = item.type === "link" && !isTweet && !compact;
  const href = `/app/items/${item.id}`;

  const text =
    highlightTerms && (matchType === "keyword" || matchType === "both") ? <Highlight text={body} terms={highlightTerms} /> : body;

  return (
    <article
      className={cn(
        "group relative flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 transition-colors hover:border-border sm:p-5",
        working && "overflow-hidden",
        optimistic && "opacity-80",
      )}
      aria-busy={working}
    >
      {working && <div aria-hidden className="shimmer pointer-events-none absolute inset-0" />}

      {showThumb && (
        <Thumbnail
          src={item.thumbnailUrl}
          siteName={item.siteName}
          faviconUrl={item.faviconUrl}
          video={item.mediaType === "video"}
        />
      )}

      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {item.type === "link" && (
            <div className="mb-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              {isTweet ? <XLogo className="size-3.5 text-foreground" /> : <Favicon src={item.faviconUrl} />}
              <span className="truncate">
                {isTweet ? (item.author ? `${item.author} on X` : "Post on X") : (item.siteName ?? "Link")}
                {!isTweet && item.author && item.mediaType === "video" ? ` · ${item.author}` : ""}
              </span>
            </div>
          )}
          {item.type === "note" && !compact && (
            <div className="mb-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <FileText className="size-3.5" aria-hidden />
              Note
            </div>
          )}
          {!isTweet && (
            <h3 className="font-serif text-[1.35rem] leading-snug text-foreground">
              {optimistic ? (
                title
              ) : (
                <Link
                  href={href}
                  className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                >
                  {title}
                </Link>
              )}
            </h3>
          )}
          {isTweet && !optimistic && (
            <Link
              href={href}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            >
              <span className="sr-only">{title}</span>
            </Link>
          )}
        </div>
        <div className="relative z-10 -mt-1 -mr-1 flex items-center gap-1">
          {item.pinned && <Pin className="size-3.5 rotate-45 text-primary" aria-label="Pinned" />}
          {!optimistic && <ItemMenu item={item} className="opacity-70 transition-opacity group-hover:opacity-100 focus-visible:opacity-100" />}
        </div>
      </div>

      {body && (
        <p
          className={cn(
            "text-[15px] leading-relaxed",
            isTweet ? "line-clamp-6 whitespace-pre-line text-foreground" : "line-clamp-3 text-muted-foreground",
          )}
        >
          {text}
        </p>
      )}
      {!body && working && item.type === "link" && (
        <p className="text-sm text-muted-foreground">Reading the page…</p>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {item.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {item.tags.map((tag) => (
              <TagChip key={tag.id} name={tag.name} color={tag.color} />
            ))}
          </div>
        )}
        {matchType && (
          <Badge variant="secondary" className="rounded-full font-normal">
            {MATCH_LABEL[matchType]}
          </Badge>
        )}
        <span className="ml-auto flex items-center gap-3">
          <StatusLine item={item} />
          <time dateTime={item.createdAt} className="text-xs text-muted-foreground">
            {relativeDate(item.createdAt)}
          </time>
        </span>
      </div>
    </article>
  );
}
