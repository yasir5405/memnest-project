"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { EmptyState } from "@/components/items/item-feed";
import { ColorPicker } from "@/components/tags/color-picker";
import { TagDot } from "@/components/tags/tag-chip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useCreateTag, useDeleteTag, useTags, useUpdateTag } from "@/hooks/use-tags";
import type { TagColor } from "@/lib/constants";
import { ApiClientError } from "@/lib/query-client";
import type { TagWithCountDTO } from "@/lib/types";
import { tagNameSchema, tagSchema, type TagInput } from "@/lib/validators";

function CreateTagForm() {
  const createTag = useCreateTag();
  const form = useForm<TagInput>({ resolver: zodResolver(tagSchema), defaultValues: { name: "", color: "clay" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const { message } = await createTag.mutateAsync(values);
      toast.success(message);
      form.reset({ name: "", color: values.color });
    } catch (error) {
      form.setError("name", { message: error instanceof Error ? error.message : "Couldn't create that tag." });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 rounded-3xl border border-border/70 bg-card p-5">
      <Field data-invalid={Boolean(errors.name)}>
        <FieldLabel htmlFor="tag-name">New tag</FieldLabel>
        <div className="flex gap-2">
          <Input
            id="tag-name"
            placeholder="e.g. reading list"
            maxLength={32}
            className="h-10 rounded-2xl"
            aria-invalid={Boolean(errors.name)}
            {...form.register("name")}
          />
          <Button type="submit" className="h-10 rounded-2xl px-5" disabled={isSubmitting}>
            {isSubmitting && <Spinner />}
            Create
          </Button>
        </div>
        <FieldError errors={[errors.name]} />
      </Field>
      <Controller
        control={form.control}
        name="color"
        render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />}
      />
    </form>
  );
}

const renameSchema = z.object({ name: tagNameSchema });

function RenameForm({ tag, onDone }: { tag: TagWithCountDTO; onDone: () => void }) {
  const updateTag = useUpdateTag();
  const form = useForm<z.infer<typeof renameSchema>>({ resolver: zodResolver(renameSchema), defaultValues: { name: tag.name } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ name }) => {
    if (name === tag.name) return onDone();
    try {
      const { message } = await updateTag.mutateAsync({ id: tag.id, input: { name } });
      toast.success(message);
      onDone();
    } catch (error) {
      form.setError("name", { message: error instanceof ApiClientError ? error.message : "Couldn't rename that tag." });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={`rename-${tag.id}`} className="sr-only">
          Rename {tag.name}
        </label>
        <Input
          id={`rename-${tag.id}`}
          autoFocus
          maxLength={32}
          className="h-8 rounded-xl"
          aria-invalid={Boolean(errors.name)}
          onKeyDown={(e) => e.key === "Escape" && onDone()}
          {...form.register("name")}
        />
        <Button type="submit" size="sm" className="rounded-xl" disabled={isSubmitting}>
          {isSubmitting && <Spinner />}
          Save
        </Button>
        <Button type="button" size="sm" variant="ghost" className="rounded-xl" onClick={onDone} disabled={isSubmitting}>
          Cancel
        </Button>
      </div>
      {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
    </form>
  );
}

function TagRow({ tag }: { tag: TagWithCountDTO }) {
  const [renaming, setRenaming] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const updateTag = useUpdateTag();
  const deleteTag = useDeleteTag();

  const recolor = (color: TagColor) =>
    updateTag.mutate(
      { id: tag.id, input: { color } },
      {
        onSuccess: ({ message }) => {
          toast.success(message);
          setColorOpen(false);
        },
        onError: (error) => toast.error(error.message),
      },
    );

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Popover open={colorOpen} onOpenChange={setColorOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex size-8 shrink-0 items-center justify-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            aria-label={`Change color of ${tag.name}`}
          >
            {updateTag.isPending ? <Spinner className="size-3.5" /> : <TagDot color={tag.color} className="size-3" />}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3" align="start">
          <ColorPicker value={tag.color} onChange={recolor} disabled={updateTag.isPending} label={`Color for ${tag.name}`} />
        </PopoverContent>
      </Popover>

      {renaming ? (
        <RenameForm tag={tag} onDone={() => setRenaming(false)} />
      ) : (
        <>
          <Link
            href={`/app?tag=${tag.id}`}
            className="group flex min-w-0 flex-1 items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="truncate text-[15px] font-medium">{tag.name}</span>
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
          </Link>
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
            {tag.count} {tag.count === 1 ? "save" : "saves"}
          </span>
          <Button variant="ghost" size="icon-sm" aria-label={`Rename ${tag.name}`} onClick={() => setRenaming(true)}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${tag.name}`} onClick={() => setDeleteOpen(true)}>
            <Trash2 />
          </Button>
        </>
      )}

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif text-2xl font-normal">Delete “{tag.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the tag from {tag.count} {tag.count === 1 ? "save" : "saves"}. The saves stay.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTag.isPending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={deleteTag.isPending}
              onClick={(event) => {
                event.preventDefault();
                deleteTag.mutate(tag.id, {
                  onSuccess: ({ message }) => {
                    toast.success(message);
                    setDeleteOpen(false);
                  },
                  onError: (error) => toast.error(error.message),
                });
              }}
            >
              {deleteTag.isPending && <Spinner />}
              Delete tag
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

export function TagsManager() {
  const { data: tags, isPending, isError, error, refetch } = useTags();
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-4xl sm:text-5xl">Tags</h1>
        <p className="text-[15px] text-muted-foreground">Shelves for your saves. We suggest some as you go; shape them however you like.</p>
      </div>
      <CreateTagForm />
      {isPending ? (
        <div className="flex flex-col gap-2" role="status" aria-label="Loading tags">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <EmptyState title="We couldn't load your tags." body={error.message}>
          <Button variant="outline" className="rounded-full" onClick={() => void refetch()}>
            Try again
          </Button>
        </EmptyState>
      ) : tags.length === 0 ? (
        <EmptyState title="No tags yet." body="Create one above, or save a few things and we'll suggest some." />
      ) : (
        <ul className="divide-y divide-border/70 rounded-3xl border border-border/70 bg-card">
          {tags.map((tag) => (
            <TagRow key={tag.id} tag={tag} />
          ))}
        </ul>
      )}
    </div>
  );
}
