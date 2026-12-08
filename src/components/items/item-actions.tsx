"use client";

import { ExternalLink, MoreHorizontal, Pin, PinOff, Tag as TagIcon, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { TagPicker } from "@/components/tags/tag-picker";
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { useDeleteItem, useUpdateItem } from "@/hooks/use-items";
import { MESSAGES } from "@/lib/messages";
import type { ItemDTO } from "@/lib/types";

export function DeleteItemDialog({
  item,
  open,
  onOpenChange,
  onDeleted,
}: {
  item: Pick<ItemDTO, "id" | "type">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}) {
  const deleteItem = useDeleteItem();
  const noun = item.type === "note" ? "note" : "link";
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-2xl font-normal">Delete this {noun}?</AlertDialogTitle>
          <AlertDialogDescription>It leaves your nest for good, along with its search index. This can&apos;t be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteItem.isPending}>Keep it</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            disabled={deleteItem.isPending}
            onClick={(event) => {
              event.preventDefault();
              deleteItem.mutate(item.id, {
                onSuccess: ({ message }) => {
                  toast.success(message);
                  onOpenChange(false);
                  onDeleted?.();
                },
                onError: (error) => toast.error(error.message),
              });
            }}
          >
            {deleteItem.isPending && <Spinner />}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function TagsDialog({ item, open, onOpenChange }: { item: ItemDTO; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="px-4 pt-4 pb-2">
          <DialogTitle className="font-serif text-2xl font-normal">Edit tags</DialogTitle>
          <DialogDescription>Pick tags to file this under, or type a new one.</DialogDescription>
        </DialogHeader>
        <TagPicker itemId={item.id} selected={item.tags} />
      </DialogContent>
    </Dialog>
  );
}

export function usePinToggle() {
  const updateItem = useUpdateItem();
  const toggle = (item: Pick<ItemDTO, "id" | "pinned">) =>
    updateItem.mutate(
      { id: item.id, input: { pinned: !item.pinned } },
      {
        onSuccess: ({ message }) => toast.success(message),
        onError: (error) => toast.error(error.message || MESSAGES.generic.error),
      },
    );
  return { toggle, pending: updateItem.isPending };
}

export function ItemMenu({ item, className }: { item: ItemDTO; className?: string }) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const pin = usePinToggle();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" className={className} aria-label="More actions" disabled={pin.pending}>
            {pin.pending ? <Spinner /> : <MoreHorizontal />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={() => pin.toggle(item)}>
            {item.pinned ? <PinOff /> : <Pin />}
            {item.pinned ? "Unpin" : "Pin to top"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setTagsOpen(true)}>
            <TagIcon /> Edit tags
          </DropdownMenuItem>
          {item.sourceUrl && (
            <DropdownMenuItem asChild>
              <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open original
              </a>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteItemDialog item={item} open={deleteOpen} onOpenChange={setDeleteOpen} />
      <TagsDialog item={item} open={tagsOpen} onOpenChange={setTagsOpen} />
    </>
  );
}
