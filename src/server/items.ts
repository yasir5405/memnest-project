import "server-only";

import { Types, type QueryFilter } from "mongoose";

import { HttpError } from "@/lib/api-response";
import { MESSAGES } from "@/lib/messages";
import { objectIdSchema } from "@/lib/validators";
import { Item, type ItemFields } from "@/models/Item";
import { Tag } from "@/models/Tag";
import { CARD_PROJECTION, type LeanItemWithTags, type PopulatedTag } from "@/server/serialize";

export type ItemFilters = { type?: "note" | "link"; tagId?: string; pinned?: boolean };

export function toObjectId(id: string, notFoundMessage: string = MESSAGES.items.notFound): Types.ObjectId {
  if (!objectIdSchema.safeParse(id).success) throw new HttpError(404, notFoundMessage);
  return new Types.ObjectId(id);
}

export function buildItemFilter(userId: string, filters: ItemFilters): QueryFilter<ItemFields> {
  const query: QueryFilter<ItemFields> = { userId };
  if (filters.type) query.type = filters.type;
  if (filters.tagId) query.tags = new Types.ObjectId(filters.tagId);
  if (filters.pinned !== undefined) query.pinned = filters.pinned;
  return query;
}

/** Finds cards by filter, populated with tags, newest first. */
export async function findCards(query: QueryFilter<ItemFields>, limit: number): Promise<LeanItemWithTags[]> {
  return Item.find(query, CARD_PROJECTION)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .populate<{ tags: PopulatedTag[] }>("tags", "name color")
    .lean<LeanItemWithTags[]>();
}

export async function findCardsByIds(userId: string, ids: string[], filters: ItemFilters = {}): Promise<LeanItemWithTags[]> {
  if (ids.length === 0) return [];
  return Item.find({ ...buildItemFilter(userId, filters), _id: { $in: ids.map((id) => new Types.ObjectId(id)) } }, CARD_PROJECTION)
    .populate<{ tags: PopulatedTag[] }>("tags", "name color")
    .lean<LeanItemWithTags[]>();
}

/** The full save (with content) if it belongs to the user, else a 404. */
export async function getOwnedItem(userId: string, id: string): Promise<LeanItemWithTags> {
  const item = await Item.findOne({ _id: toObjectId(id), userId })
    .populate<{ tags: PopulatedTag[] }>("tags", "name color")
    .lean<LeanItemWithTags>();
  if (!item) throw new HttpError(404, MESSAGES.items.notFound);
  return item;
}

/** Verifies every tag id belongs to the user; 404 otherwise. */
export async function assertOwnedTags(userId: string, tagIds: string[]): Promise<Types.ObjectId[]> {
  const unique = [...new Set(tagIds)];
  const ids = unique.map((id) => toObjectId(id, MESSAGES.tags.notFound));
  const count = await Tag.countDocuments({ _id: { $in: ids }, userId });
  if (count !== ids.length) throw new HttpError(404, MESSAGES.tags.notFound);
  return ids;
}

export function encodeCursor(item: { createdAt: Date; _id: Types.ObjectId }): string {
  return `${item.createdAt.getTime()}.${String(item._id)}`;
}

export function decodeCursor(cursor: string): QueryFilter<ItemFields> {
  const [ms, id] = cursor.split(".");
  const createdAt = new Date(Number(ms));
  const _id = new Types.ObjectId(id);
  return { $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: _id } }] };
}
