"use client";

import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { TagDot } from "@/components/tags/tag-chip";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Spinner } from "@/components/ui/spinner";
import { useUpdateItem } from "@/hooks/use-items";
import { useCreateTag, useTags } from "@/hooks/use-tags";
import { randomTagColor } from "@/lib/constants";
import { MESSAGES } from "@/lib/messages";
import type { TagDTO } from "@/lib/types";
import { tagNameSchema } from "@/lib/validators";

/** Combobox to attach/detach existing tags or create one inline. */
export function TagPicker({ itemId, selected }: { itemId: string; selected: TagDTO[] }) {
  const [query, setQuery] = useState("");
  const { data: tags = [], isLoading } = useTags();
  const updateItem = useUpdateItem();
  const createTag = useCreateTag();
  const selectedIds = new Set(selected.map((t) => t.id));
  const busy = updateItem.isPending || createTag.isPending;

  const setTags = (tagIds: string[], successMessage: string = MESSAGES.items.tagsUpdated) =>
    updateItem.mutate(
      { id: itemId, input: { tagIds } },
      {
        onSuccess: () => toast.success(successMessage),
        onError: (error) => toast.error(error.message),
      },
    );

  const toggle = (tagId: string) => {
    const next = selectedIds.has(tagId) ? [...selectedIds].filter((id) => id !== tagId) : [...selectedIds, tagId];
    setTags(next);
  };

  const trimmed = query.trim();
  const exists = tags.some((t) => t.name.toLowerCase() === trimmed.toLowerCase());
  const validName = tagNameSchema.safeParse(trimmed).success;

  const create = () => {
    if (!validName) return;
    createTag.mutate(
      { name: trimmed, color: randomTagColor() },
      {
        onSuccess: ({ data }) => {
          setQuery("");
          setTags([...selectedIds, data.id], `Tagged “${data.name}”.`);
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <Command loop>
      <CommandInput placeholder="Find or create a tag…" value={query} onValueChange={setQuery} maxLength={32} />
      <CommandList>
        <CommandEmpty>{isLoading ? "Loading tags…" : trimmed ? "No tag by that name yet." : "No tags yet. Type to create one."}</CommandEmpty>
        {tags.length > 0 && (
          <CommandGroup heading="Tags">
            {tags.map((tag) => (
              <CommandItem key={tag.id} value={tag.name} onSelect={() => toggle(tag.id)} disabled={busy}>
                <TagDot color={tag.color} />
                <span className="truncate">{tag.name}</span>
                {selectedIds.has(tag.id) && <Check className="ml-auto size-4" aria-label="Attached" />}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {trimmed && !exists && validName && (
          <CommandGroup heading="New">
            <CommandItem value={`create ${trimmed}`} onSelect={create} disabled={busy}>
              {createTag.isPending ? <Spinner /> : <Plus />}
              Create “{trimmed}”
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
}
