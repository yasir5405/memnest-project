import "server-only";

import type { Types } from "mongoose";

import type { ItemStatus, ItemType, MediaType, TagColor, TitleSource } from "@/lib/constants";
import type { ItemDTO, TagDTO } from "@/lib/types";

export type PopulatedTag = { _id: Types.ObjectId; name: string; color: string };

/** A lean Item with `tags` populated (name, color). `content` may be omitted by projection. */
export type LeanItemWithTags = {
  _id: Types.ObjectId;
  type: string;
  title?: string | null;
  titleSource?: string | null;
  content?: string | null;
  excerpt?: string | null;
  sourceUrl?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  thumbnailUrl?: string | null;
  siteName?: string | null;
  faviconUrl?: string | null;
  author?: string | null;
  mediaType?: string | null;
  status: string;
  processingError?: string | null;
  tags: PopulatedTag[];
  pinned?: boolean | null;
  createdAt: Date;
  updatedAt: Date;
};

export function serializeTag(tag: PopulatedTag): TagDTO {
  return { id: String(tag._id), name: tag.name, color: tag.color as TagColor };
}

export function serializeItem(item: LeanItemWithTags, { includeContent = false } = {}): ItemDTO {
  const dto: ItemDTO = {
    id: String(item._id),
    type: item.type as ItemType,
    title: item.title ?? null,
    titleSource: (item.titleSource ?? null) as TitleSource | null,
    excerpt: item.excerpt ?? "",
    sourceUrl: item.sourceUrl ?? null,
    ogTitle: item.ogTitle ?? null,
    ogDescription: item.ogDescription ?? null,
    thumbnailUrl: item.thumbnailUrl ?? null,
    siteName: item.siteName ?? null,
    faviconUrl: item.faviconUrl ?? null,
    author: item.author ?? null,
    mediaType: (item.mediaType ?? null) as MediaType | null,
    status: item.status as ItemStatus,
    processingError: item.processingError ?? null,
    // Populated refs to deleted tags come back as null; skip them.
    tags: (item.tags ?? []).filter((tag): tag is PopulatedTag => Boolean(tag && tag.name)).map(serializeTag),
    pinned: Boolean(item.pinned),
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
  if (includeContent) dto.content = item.content ?? "";
  return dto;
}

/** Card projection: everything except the full text. */
export const CARD_PROJECTION = { content: 0 } as const;
