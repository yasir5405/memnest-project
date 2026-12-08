import "server-only";

import type { Types } from "mongoose";

import { randomTagColor, type TagColor } from "@/lib/constants";
import type { TagWithCountDTO } from "@/lib/types";
import { Item } from "@/models/Item";
import { TAG_COLLATION, Tag, type LeanTag } from "@/models/Tag";

/** Finds tags by name (case-insensitive) and creates the missing ones with random colors. */
export async function ensureTagsByName(userId: string, names: string[]): Promise<Types.ObjectId[]> {
  const ids: Types.ObjectId[] = [];
  for (const name of names) {
    const trimmed = name.trim().slice(0, 32);
    if (!trimmed) continue;
    let tag = await Tag.findOne({ userId, name: trimmed }).collation(TAG_COLLATION).lean<LeanTag>();
    if (!tag) {
      try {
        const created = await Tag.create({ userId, name: trimmed, color: randomTagColor() });
        tag = created.toObject() as LeanTag;
      } catch {
        // Created concurrently by another request: read it back.
        tag = await Tag.findOne({ userId, name: trimmed }).collation(TAG_COLLATION).lean<LeanTag>();
      }
    }
    if (tag && !ids.some((id) => id.equals(tag._id))) ids.push(tag._id);
  }
  return ids;
}

export async function listTagsWithCounts(userId: string): Promise<TagWithCountDTO[]> {
  const [tags, counts] = await Promise.all([
    Tag.find({ userId }).collation(TAG_COLLATION).sort({ name: 1 }).lean<LeanTag[]>(),
    Item.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { userId } },
      { $unwind: "$tags" },
      { $group: { _id: "$tags", count: { $sum: 1 } } },
    ]),
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));
  return tags.map((tag) => ({
    id: String(tag._id),
    name: tag.name,
    color: tag.color as TagColor,
    count: countById.get(String(tag._id)) ?? 0,
    createdAt: tag.createdAt.toISOString(),
  }));
}
