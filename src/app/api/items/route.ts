import { after } from "next/server";

import { handleError, ok, readJson } from "@/lib/api-response";
import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import type { ItemsPage } from "@/lib/types";
import { siteNameFromUrl } from "@/lib/utils";
import { createItemSchema, listItemsSchema } from "@/lib/validators";
import { requireUser } from "@/lib/session";
import { Item } from "@/models/Item";
import { guessMediaType } from "@/server/enrich";
import { buildItemFilter, decodeCursor, encodeCursor, findCards, getOwnedItem } from "@/server/items";
import { processItem } from "@/server/process-item";
import { serializeItem } from "@/server/serialize";
import { makeExcerpt } from "@/server/text";

// Background enrichment runs in after(); give it room on Vercel.
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const input = listItemsSchema.parse(params);
    await connectDB();

    const filters = {
      type: input.type,
      tagId: input.tagId,
      pinned: input.pinned === undefined ? undefined : input.pinned === "true",
    };
    const base = buildItemFilter(user.id, filters);

    // First page: pinned saves first (unless filtering by pin state), then the newest unpinned.
    let pinned: Awaited<ReturnType<typeof findCards>> = [];
    let query = base;
    if (filters.pinned === undefined) {
      if (!input.cursor) pinned = await findCards({ ...base, pinned: true }, 50);
      query = { ...base, pinned: { $ne: true } };
    }
    if (input.cursor) query = { $and: [query, decodeCursor(input.cursor)] };

    const rest = await findCards(query, input.limit + 1);
    const hasMore = rest.length > input.limit;
    const page = rest.slice(0, input.limit);
    const last = page[page.length - 1];

    const data: ItemsPage = {
      items: [...pinned, ...page].map((item) => serializeItem(item)),
      nextCursor: hasMore && last ? encodeCursor(last) : null,
    };
    return ok(data, data.items.length ? MESSAGES.items.listed : MESSAGES.items.empty);
  } catch (error) {
    return handleError(error, "GET /api/items");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = createItemSchema.parse(await readJson(request));
    await connectDB();

    const title = input.title?.trim() || null;
    const created =
      input.type === "note"
        ? await Item.create({
            userId: user.id,
            type: "note",
            title,
            titleSource: title ? "user" : null,
            content: input.content,
            excerpt: makeExcerpt(input.content),
            status: "pending",
          })
        : await Item.create({
            userId: user.id,
            type: "link",
            title,
            titleSource: title ? "user" : null,
            content: "",
            excerpt: "",
            sourceUrl: input.sourceUrl,
            siteName: siteNameFromUrl(input.sourceUrl),
            mediaType: guessMediaType(input.sourceUrl),
            status: "pending",
          });

    const id = String(created._id);
    after(async () => {
      try {
        await processItem(id);
      } catch (error) {
        console.error(`[process-item] item=${id} step=after:`, error);
      }
    });

    const item = await getOwnedItem(user.id, id);
    return ok(serializeItem(item), input.type === "note" ? MESSAGES.items.noteSaved : MESSAGES.items.linkSaved, 201);
  } catch (error) {
    return handleError(error, "POST /api/items");
  }
}
