import "server-only";

import { randomUUID } from "node:crypto";

import { Types } from "mongoose";

import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import { Chunk } from "@/models/Chunk";
import { Item, type ItemFields } from "@/models/Item";
import { Tag, type LeanTag } from "@/models/Tag";
import { replaceItemChunks } from "@/server/embeddings";
import { EnrichError, enrichLink, type Enrichment } from "@/server/enrich";
import { isAiEnabled } from "@/server/gemini";
import { generateTitle, suggestTags } from "@/server/llm";
import { ensureTagsByName } from "@/server/tags";
import { fallbackTitle, makeExcerpt } from "@/server/text";

type LeanProcessingItem = ItemFields & { _id: Types.ObjectId };

function log(itemId: string, step: string, error: unknown) {
  console.error(`[process-item] item=${itemId} step=${step}:`, error instanceof Error ? error.message : error);
}

/**
 * Enrich → excerpt → title → chunk/embed → tags → ready.
 * Optional steps (title, tags) never fail the save. Enrichment or embedding
 * failures mark it `failed` with a short reason but keep what was saved,
 * so it stays keyword-searchable and can be retried.
 */
export async function processItem(itemId: string): Promise<void> {
  await connectDB();
  const token = randomUUID();
  const _id = new Types.ObjectId(itemId);

  const item = await Item.findOneAndUpdate(
    { _id },
    { $set: { status: "processing", processingError: null, processingToken: token } },
    { returnDocument: "after" },
  ).lean<LeanProcessingItem>();
  if (!item) return;

  // Only the latest run for a save may write; an edit mid-run starts a newer one.
  const current = { _id, processingToken: token };
  let failure: string | null = null;

  try {
    const update: Partial<ItemFields> = {};

    // 1. Enrich links.
    let enrichment: Enrichment | null = null;
    if (item.type === "link" && item.sourceUrl) {
      try {
        enrichment = await enrichLink(item.sourceUrl);
        Object.assign(update, enrichment);
      } catch (error) {
        failure = error instanceof EnrichError ? error.userMessage : MESSAGES.processing.enrichFailed;
        log(itemId, "enrich", error instanceof EnrichError && error.cause ? error.cause : error);
      }
    }

    const content = enrichment?.content ?? item.content ?? "";
    const ogTitle = enrichment?.ogTitle ?? item.ogTitle ?? null;

    // 2. Excerpt.
    update.excerpt = makeExcerpt(content || enrichment?.ogDescription || item.ogDescription || "");

    // 3. Title for notes the user didn't name.
    let title = item.title ?? null;
    if (item.type === "note" && item.titleSource !== "user" && content.trim()) {
      let aiTitle: string | null = null;
      try {
        aiTitle = await generateTitle(content);
      } catch (error) {
        log(itemId, "title", error);
      }
      title = aiTitle ?? fallbackTitle(content);
      update.title = title;
      update.titleSource = aiTitle ? "ai" : "fallback";
    }

    // Persist what we have so far: the save is keyword-searchable from here on.
    const saved = await Item.updateOne(current, { $set: update });
    if (saved.matchedCount === 0) return;

    // 4. Chunk + embed.
    if (!failure) {
      if (isAiEnabled()) {
        try {
          await replaceItemChunks({ _id, userId: item.userId, title, ogTitle, content });
          // Deleted while we were embedding? Don't leave orphaned chunks behind.
          if (!(await Item.exists({ _id }))) {
            await Chunk.deleteMany({ itemId: _id });
            return;
          }
        } catch (error) {
          failure = MESSAGES.processing.embedFailed;
          log(itemId, "embed", error);
        }
      } else {
        // AI is off: stale vectors from an older version of the text would mislead search.
        await Chunk.deleteMany({ itemId: _id, userId: item.userId });
      }
    }

    // 5. Suggest tags (only for saves the user hasn't tagged).
    if (!failure && isAiEnabled() && (item.tags?.length ?? 0) === 0) {
      try {
        const existing = await Tag.find({ userId: item.userId }, { name: 1 }).lean<Pick<LeanTag, "name">[]>();
        const text = [title, ogTitle, content].filter(Boolean).join("\n\n");
        const suggested = await suggestTags(text, existing.map((t) => t.name));
        if (suggested?.length) {
          const tagIds = await ensureTagsByName(item.userId, suggested);
          if (tagIds.length) await Item.updateOne(current, { $addToSet: { tags: { $each: tagIds } } });
        }
      } catch (error) {
        log(itemId, "tags", error);
      }
    }
  } catch (error) {
    failure = MESSAGES.processing.enrichFailed;
    log(itemId, "unexpected", error);
  }

  // 6. Done.
  await Item.updateOne(current, {
    $set: { status: failure ? "failed" : "ready", processingError: failure, processingToken: null },
  });
}
