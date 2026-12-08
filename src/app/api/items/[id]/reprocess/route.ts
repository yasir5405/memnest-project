import { after } from "next/server";

import { handleError, ok } from "@/lib/api-response";
import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import { requireUser } from "@/lib/session";
import { Item } from "@/models/Item";
import { getOwnedItem, toObjectId } from "@/server/items";
import { processItem } from "@/server/process-item";
import { serializeItem } from "@/server/serialize";

export const maxDuration = 60;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await connectDB();
    await getOwnedItem(user.id, id);
    await Item.updateOne({ _id: toObjectId(id), userId: user.id }, { $set: { status: "pending", processingError: null } });
    after(async () => {
      try {
        await processItem(id);
      } catch (error) {
        console.error(`[process-item] item=${id} step=after:`, error);
      }
    });
    const item = await getOwnedItem(user.id, id);
    return ok(serializeItem(item), MESSAGES.items.reprocessing, 202);
  } catch (error) {
    return handleError(error, "POST /api/items/[id]/reprocess");
  }
}
