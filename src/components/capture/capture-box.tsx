"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Link2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { useCurrentUser } from "@/components/layout/user-context";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useCreateItem } from "@/hooks/use-items";
import { ApiClientError } from "@/lib/query-client";
import { cn, getFirstName, hostnameOf } from "@/lib/utils";
import { captureSchema, normalizeUrl, type CaptureInput } from "@/lib/validators";

const MAX_HEIGHT = 360;

export function CaptureBox() {
  const { user } = useCurrentUser();
  const firstName = getFirstName(user.name);
  const createItem = useCreateItem();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const form = useForm<CaptureInput>({
    resolver: zodResolver(captureSchema),
    defaultValues: { content: "" },
  });
  const value = useWatch({ control: form.control, name: "content" }) ?? "";
  const hasValue = value.length > 0;
  const linkUrl = normalizeUrl(value);
  const error = form.formState.errors.content?.message ?? form.formState.errors.root?.message;
  const { ref: registerRef, ...field } = form.register("content", {
    onChange: () => {
      if (form.formState.errors.content || form.formState.errors.root) form.clearErrors();
    },
  });

  // Auto-grow up to MAX_HEIGHT.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
    el.style.overflowY = el.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
  }, [value]);

  const save = async ({ content }: CaptureInput) => {
    const url = normalizeUrl(content);
    const input = url ? ({ type: "link", sourceUrl: url } as const) : ({ type: "note", content } as const);
    // Clear right away; the optimistic card shows at the top of the feed.
    form.reset({ content: "" });
    try {
      const { message } = await createItem.mutateAsync(input);
      toast.success(message);
    } catch (err) {
      form.reset({ content });
      const message = err instanceof ApiClientError ? (err.issues?.[0]?.message ?? err.message) : "Couldn't save that. Try again.";
      form.setError("root", { message });
      textareaRef.current?.focus();
    }
  };
  // Wrapped so handleSubmit (and the refs it touches) only runs on submit, not during render.
  const onSubmit = (event?: React.BaseSyntheticEvent) => form.handleSubmit(save)(event);

  const onLink = () => {
    const el = textareaRef.current;
    if (!el) return;
    if (!form.getValues("content")) form.setValue("content", "https://");
    el.focus();
    requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
  };

  return (
    <form onSubmit={onSubmit} noValidate className="rounded-3xl border border-border/70 bg-card px-5 pt-4 pb-3 transition-colors focus-within:border-ring/40 sm:px-6 sm:pt-5">
      <label htmlFor="capture" className="sr-only">
        What&apos;s on your mind?
      </label>
      <textarea
        id="capture"
        {...field}
        ref={(el) => {
          registerRef(el);
          textareaRef.current = el;
        }}
        rows={hasValue ? 2 : 1}
        placeholder={`What's on your mind${firstName ? `, ${firstName}` : ""}?`}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            void onSubmit();
          }
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "capture-error" : linkUrl ? "capture-hint" : undefined}
        className={cn(
          "block w-full resize-none border-0 bg-transparent p-0 text-foreground outline-none placeholder:text-muted-foreground/80 focus-visible:ring-0",
          hasValue ? "font-sans text-[17px] leading-relaxed" : "font-serif text-[1.75rem] leading-tight sm:text-[2rem]",
        )}
      />
      <div className="mt-4 h-px bg-border/70" />
      <div className="flex min-h-11 items-center gap-2 pt-2">
        <Button type="button" variant="ghost" size="sm" className="-ml-2 rounded-full text-muted-foreground" onClick={onLink} aria-label="Add a link">
          <Link2 /> Link
        </Button>
        <div className="ml-auto flex items-center gap-3">
          {hasValue ? (
            <>
              <span className="hidden text-xs text-muted-foreground sm:inline">⌘/Ctrl + Enter</span>
              <Button type="submit" className="h-9 rounded-full px-5" disabled={createItem.isPending && !hasValue}>
                {form.formState.isSubmitting && <Spinner />}
                Save
              </Button>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">We&apos;ll file it for you</span>
          )}
        </div>
      </div>
      {linkUrl && !error && (
        <p id="capture-hint" className="pb-1 text-xs text-muted-foreground">
          Saving as a link · <span className="font-medium text-foreground">{hostnameOf(linkUrl)}</span>
        </p>
      )}
      {error && (
        <p id="capture-error" role="alert" className="pb-1 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
