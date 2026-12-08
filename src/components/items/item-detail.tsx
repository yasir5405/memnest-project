"use client";

import { format } from "date-fns";
import { ArrowLeft, ExternalLink, Pin, PinOff, Plus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { DeleteItemDialog, usePinToggle } from "@/components/items/item-actions";
import { ItemCard, relativeDate } from "@/components/items/item-card";
import { EmptyState } from "@/components/items/item-feed";
import { Favicon, Thumbnail, XLogo } from "@/components/items/item-visuals";
import { TagChip } from "@/components/tags/tag-chip";
import { TagPicker } from "@/components/tags/tag-picker";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { isWorking, useItem, useReprocessItem, useUpdateItem } from "@/hooks/use-items";
import { ApiClientError } from "@/lib/query-client";
import type { ItemDetailDTO } from "@/lib/types";
import { cn, displayTitle } from "@/lib/utils";

const COLLAPSE_AFTER_WORDS = 600;

function useAutosize(ref: React.RefObject<HTMLTextAreaElement | null>, value: string) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [ref, value]);
}

function TitleEditor({ item }: { item: ItemDetailDTO }) {
  const updateItem = useUpdateItem();
  const shown = displayTitle(item);
  const [draft, setDraft] = useState(item.title ?? "");
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useAutosize(ref, draft || shown);

  // Pick up titles written in the background (AI or fallback) while not editing.
  const [seenTitle, setSeenTitle] = useState(item.title);
  if (item.title !== seenTitle && !focused) {
    setSeenTitle(item.title);
    setDraft(item.title ?? "");
  }

  const commit = () => {
    const next = draft.trim().replace(/\s+/g, " ");
    if (next === (item.title ?? "")) return;
    if (next.length > 160) {
      toast.error("Keep titles under 160 characters.");
      return;
    }
    updateItem.mutate(
      { id: item.id, input: { title: next || null } },
      {
        onSuccess: ({ message }) => toast.success(next ? message : "Title cleared. We'll write one for you."),
        onError: (error) => {
          toast.error(error.message);
          setDraft(item.title ?? "");
        },
      },
    );
  };

  return (
    <div className="relative">
      <label htmlFor="item-title" className="sr-only">
        Title
      </label>
      <textarea
        id="item-title"
        ref={ref}
        rows={1}
        value={draft}
        placeholder={shown}
        maxLength={160}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") {
            setDraft(item.title ?? "");
            e.currentTarget.blur();
          }
        }}
        className="block w-full resize-none overflow-hidden border-0 bg-transparent p-0 font-serif text-4xl leading-tight text-foreground outline-none placeholder:text-foreground focus:placeholder:text-muted-foreground/60 sm:text-5xl"
      />
      {updateItem.isPending && <Spinner className="absolute -left-6 top-3 hidden text-muted-foreground sm:block" />}
    </div>
  );
}

function NoteEditor({ item }: { item: ItemDetailDTO }) {
  const updateItem = useUpdateItem();
  const [draft, setDraft] = useState(item.content);
  const [saved, setSaved] = useState(item.content);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedOnce, setSavedOnce] = useState(false);
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const { mutate, isPending } = updateItem;
  useAutosize(ref, draft);

  const emptyError = draft.trim() ? null : "A note can't be empty.";
  const dirty = draft !== saved;

  // Autosave, debounced 800ms after the last keystroke.
  useEffect(() => {
    if (!dirty || !draft.trim()) return;
    const timer = setTimeout(() => {
      mutate(
        { id: item.id, input: { content: draft } },
        {
          onSuccess: () => {
            setSaved(draft);
            setSaveError(null);
            setSavedOnce(true);
          },
          onError: (err) =>
            setSaveError(err instanceof ApiClientError ? (err.issues?.[0]?.message ?? err.message) : "Couldn't save. Keep typing and we'll try again."),
        },
      );
    }, 800);
    return () => clearTimeout(timer);
  }, [draft, dirty, item.id, mutate]);

  const error = emptyError ?? saveError;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="note-content" className="sr-only">
        Note
      </label>
      <textarea
        id="note-content"
        ref={ref}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby="note-status"
        className="min-h-48 w-full resize-none border-0 bg-transparent p-0 text-[17px] leading-[1.75] text-foreground outline-none"
      />
      <p id="note-status" className={cn("h-5 text-xs", error ? "text-destructive" : "text-muted-foreground")} aria-live="polite">
        {error ??
          (dirty || isPending ? (
            <span className="inline-flex items-center gap-1.5">
              <Spinner className="size-3" /> Saving…
            </span>
          ) : savedOnce ? (
            "Saved"
          ) : (
            ""
          ))}
      </p>
    </div>
  );
}

function ReadableText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const { shown, truncated } = useMemo(() => {
    const words = text.split(/\s+/);
    if (expanded || words.length <= COLLAPSE_AFTER_WORDS) return { shown: text, truncated: false };
    // Cut on a word boundary while keeping paragraph breaks.
    let count = 0;
    let index = 0;
    const re = /\S+/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) && count < COLLAPSE_AFTER_WORDS) {
      count++;
      index = match.index + match[0].length;
    }
    return { shown: `${text.slice(0, index)}…`, truncated: true };
  }, [text, expanded]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 text-[17px] leading-[1.75] text-foreground/90">
        {shown.split(/\n{2,}/).map((paragraph, i) => (
          <p key={i} className="whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </div>
      {(truncated || expanded) && (
        <Button variant="outline" className="w-fit rounded-full" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Show less" : "Show full text"}
        </Button>
      )}
    </div>
  );
}

function LinkBody({ item }: { item: ItemDetailDTO }) {
  const isTweet = item.mediaType === "tweet";
  const reprocess = useReprocessItem();
  return (
    <div className="flex flex-col gap-6">
      {isTweet ? (
        <a
          href={item.sourceUrl ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col gap-4 rounded-2xl border border-border/80 bg-card p-5 outline-none transition-colors hover:border-border focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <XLogo className="size-4" />
            {item.author ?? "Post on X"}
          </span>
          <span className="whitespace-pre-line text-lg leading-relaxed">{item.content || item.excerpt || "Reading the post…"}</span>
        </a>
      ) : (
        <a
          href={item.sourceUrl ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.mediaType === "video" ? "Watch on YouTube" : "Open original"}
          className="block rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Thumbnail
            src={item.thumbnailUrl}
            siteName={item.siteName}
            faviconUrl={item.faviconUrl}
            video={item.mediaType === "video"}
            className="rounded-2xl"
            large
          />
        </a>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {item.sourceUrl && (
          <Button asChild className="rounded-full">
            <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink /> Open original
            </a>
          </Button>
        )}
        {item.status === "failed" && (
          <Button
            variant="outline"
            className="rounded-full"
            disabled={reprocess.isPending}
            onClick={() =>
              reprocess.mutate(item.id, {
                onSuccess: ({ message }) => toast.success(message),
                onError: (error) => toast.error(error.message),
              })
            }
          >
            {reprocess.isPending && <Spinner />}
            Retry reading the page
          </Button>
        )}
      </div>

      {item.ogDescription && !isTweet && item.mediaType !== "video" && (
        <p className="border-l-2 border-secondary pl-4 text-[15px] leading-relaxed text-muted-foreground">{item.ogDescription}</p>
      )}

      {!isTweet && item.content && item.mediaType !== "video" && (
        <section aria-label="Readable text" className="pt-2">
          <ReadableText text={item.content} />
        </section>
      )}
      {!isTweet && item.mediaType === "video" && item.ogDescription && (
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-muted-foreground">{item.ogDescription}</p>
      )}
      {!item.content && isWorking(item) && <p className="text-sm text-muted-foreground">Reading the page…</p>}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Loading">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-12 w-3/4" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="mt-6 h-40 w-full rounded-2xl" />
    </div>
  );
}

export function ItemDetail({ id }: { id: string }) {
  const router = useRouter();
  const { data: item, isPending, isError, error } = useItem(id);
  const pin = usePinToggle();
  const updateItem = useUpdateItem();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-8">
      <Button variant="ghost" size="sm" className="-ml-2 w-fit rounded-full text-muted-foreground" asChild>
        <Link href="/app">
          <ArrowLeft /> Back
        </Link>
      </Button>

      {isPending ? (
        <DetailSkeleton />
      ) : isError ? (
        <EmptyState
          title={error instanceof ApiClientError && error.code === 404 ? "This save isn't here." : "We couldn't open this save."}
          body={error.message}
        >
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/app">Back to your nest</Link>
          </Button>
        </EmptyState>
      ) : (
        <article className="flex flex-col gap-8">
          <header className="flex flex-col gap-4">
            <TitleEditor item={item} />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              {item.type === "link" ? (
                <span className="inline-flex items-center gap-1.5">
                  {item.mediaType === "tweet" ? <XLogo className="size-3.5" /> : <Favicon src={item.faviconUrl} />}
                  {item.siteName ?? "Link"}
                </span>
              ) : (
                <span>Note</span>
              )}
              <span aria-hidden>·</span>
              <time dateTime={item.createdAt} title={format(new Date(item.createdAt), "PPpp")}>
                Saved {relativeDate(item.createdAt)}
              </time>
              {item.titleSource === "ai" && (
                <>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="size-3.5" aria-hidden /> Title written by AI
                  </span>
                </>
              )}
              {isWorking(item) && (
                <>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Spinner className="size-3" /> Filing…
                  </span>
                </>
              )}
              {item.status === "failed" && item.processingError && (
                <>
                  <span aria-hidden>·</span>
                  <span className="text-destructive">{item.processingError}</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {item.tags.map((tag) => (
                <TagChip
                  key={tag.id}
                  name={tag.name}
                  color={tag.color}
                  onRemove={() =>
                    updateItem.mutate(
                      { id: item.id, input: { tagIds: item.tags.filter((t) => t.id !== tag.id).map((t) => t.id) } },
                      {
                        onSuccess: () => toast.success(`Removed “${tag.name}”.`),
                        onError: (err) => toast.error(err.message),
                      },
                    )
                  }
                />
              ))}
              <Popover open={tagsOpen} onOpenChange={setTagsOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="xs" className="rounded-full">
                    <Plus /> {item.tags.length ? "Tag" : "Add a tag"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-72 p-0" align="start">
                  <TagPicker itemId={item.id} selected={item.tags} />
                </PopoverContent>
              </Popover>
              <div className="ml-auto flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  onClick={() => pin.toggle(item)}
                  disabled={pin.pending}
                  aria-pressed={item.pinned}
                >
                  {pin.pending ? <Spinner /> : item.pinned ? <PinOff /> : <Pin />}
                  {item.pinned ? "Unpin" : "Pin"}
                </Button>
                <Button variant="ghost" size="sm" className="rounded-full text-destructive hover:text-destructive" onClick={() => setDeleteOpen(true)}>
                  <Trash2 /> Delete
                </Button>
              </div>
            </div>
          </header>

          {item.type === "note" ? <NoteEditor key={item.id} item={item} /> : <LinkBody item={item} />}

          {item.related.length > 0 && (
            <section aria-labelledby="related-heading" className="flex flex-col gap-4 border-t border-border/70 pt-8">
              <h2 id="related-heading" className="font-serif text-3xl">
                Related in your nest
              </h2>
              <div className="flex flex-col gap-3">
                {item.related.map((related) => (
                  <ItemCard key={related.id} item={related} compact />
                ))}
              </div>
            </section>
          )}

          <DeleteItemDialog
            item={item}
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            onDeleted={() => {
              router.replace("/app");
            }}
          />
        </article>
      )}
    </div>
  );
}
