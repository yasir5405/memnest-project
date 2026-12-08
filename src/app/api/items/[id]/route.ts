import { after } from "next/server";

import { HttpError, handleError, ok, readJson } from "@/lib/api-response";
import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import type { ItemDetailDTO, ItemDTO } from "@/lib/types";
import { updateItemSchema } from "@/lib/validators";
import { requireUser } from "@/lib/session";
import { Chunk } from "@/models/Chunk";
import { Item, type ItemFields } from "@/models/Item";
import { l2normalize } from "@/server/embeddings";
import { isAiEnabled } from "@/server/gemini";
import { assertOwnedTags, findCardsByIds, getOwnedItem, toObjectId } from "@/server/items";
import { processItem } from "@/server/process-item";
import { MIN_SEMANTIC_SIMILARITY } from "@/server/search";
import { serializeItem } from "@/server/serialize";
import { makeExcerpt } from "@/server/text";
import { bestChunkPerItem, vectorSearch } from "@/server/vector-search";

export const maxDuration = 60;

type Context = { params: Promise<{ id: string }> };

/** Up to 5 other saves similar to this one (mean of its chunk vectors). */
async function relatedItems(userId: string, itemId: string): Promise<ItemDTO[]> {
  if (!isAiEnabled()) return [];
  const chunks = await Chunk.find({ userId, itemId: toObjectId(itemId) }, { embedding: 1 }).lean<{ embedding: number[] }[]>();
  if (chunks.length === 0) return [];
  const dims = chunks[0]!.embedding.length;
  const mean = new Array<number>(dims).fill(0);
  for (const chunk of chunks) for (let i = 0; i < dims; i++) mean[i]! += chunk.embedding[i] ?? 0;
  const hits = bestChunkPerItem(await vectorSearch(userId, l2normalize(mean), 30, { excludeItemId: itemId }))
    .filter((hit) => hit.score >= MIN_SEMANTIC_SIMILARITY)
    .slice(0, 5);
  const cards = await findCardsByIds(userId, hits.map((h) => h.itemId));
  const byId = new Map(cards.map((c) => [String(c._id), c]));
  return hits.flatMap((hit) => {
    const card = byId.get(hit.itemId);
    return card ? [serializeItem(card)] : [];
  });
}

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await connectDB();
    const item = await getOwnedItem(user.id, id);
    let related: ItemDTO[] = [];
    try {
      related = await relatedItems(user.id, id);
    } catch (error) {
      console.error(`[api] related items failed item=${id}:`, error);
    }
    const data: ItemDetailDTO = { ...serializeItem(item, { includeContent: true }), content: item.content ?? "", related };
    return ok(data, MESSAGES.items.loaded);
  } catch (error) {
    return handleError(error, "GET /api/items/[id]");
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = updateItemSchema.parse(await readJson(request));
    await connectDB();
    const existing = await getOwnedItem(user.id, id);

    const set: Partial<ItemFields> = {};
    let reprocess = false;
    let message: string = MESSAGES.items.updated;

    if (input.title !== undefined) {
      const title = input.title?.trim() || null;
      set.title = title;
      set.titleSource = title ? "user" : null;
      message = MESSAGES.items.titleUpdated;
      // Clearing the title of a note lets the pipeline write one again.
      if (!title && existing.type === "note") reprocess = true;
    }
    if (input.content !== undefined) {
      if (existing.type !== "note") throw new HttpError(400, MESSAGES.items.contentOnlyForNotes);
      if (input.content !== existing.content) {
        set.content = input.content;
        set.excerpt = makeExcerpt(input.content);
        reprocess = true;
      }
      message = MESSAGES.items.updated;
    }
    if (input.pinned !== undefined) {
      set.pinned = input.pinned;
      message = input.pinned ? MESSAGES.items.pinned : MESSAGES.items.unpinned;
    }
    if (input.tagIds !== undefined) {
      set.tags = await assertOwnedTags(user.id, input.tagIds);
      message = MESSAGES.items.tagsUpdated;
    }
    if (reprocess) set.status = "pending";

    await Item.updateOne({ _id: toObjectId(id), userId: user.id }, { $set: set });
    if (reprocess) {
      after(async () => {
        try {
          await processItem(id);
        } catch (error) {
          console.error(`[process-item] item=${id} step=after:`, error);
        }
      });
    }

    const updated = await getOwnedItem(user.id, id);
    return ok(serializeItem(updated, { includeContent: true }), message);
  } catch (error) {
    return handleError(error, "PATCH /api/items/[id]");
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await connectDB();
    const _id = toObjectId(id);
    const result = await Item.deleteOne({ _id, userId: user.id });
    if (result.deletedCount === 0) throw new HttpError(404, MESSAGES.items.notFound);
    await Chunk.deleteMany({ itemId: _id, userId: user.id });
    return ok({ id }, MESSAGES.items.deleted);
  } catch (error) {
    return handleError(error, "DELETE /api/items/[id]");
  }
}
