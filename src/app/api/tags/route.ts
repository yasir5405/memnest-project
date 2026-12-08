import { handleError, ok, readJson } from "@/lib/api-response";
import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import type { TagWithCountDTO } from "@/lib/types";
import { tagSchema } from "@/lib/validators";
import { requireUser } from "@/lib/session";
import { Tag } from "@/models/Tag";
import { listTagsWithCounts } from "@/server/tags";
import type { TagColor } from "@/lib/constants";

export async function GET() {
  try {
    const user = await requireUser();
    await connectDB();
    return ok(await listTagsWithCounts(user.id), MESSAGES.tags.listed);
  } catch (error) {
    return handleError(error, "GET /api/tags");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = tagSchema.parse(await readJson(request));
    await connectDB();
    const tag = await Tag.create({ userId: user.id, name: input.name, color: input.color });
    const data: TagWithCountDTO = {
      id: String(tag._id),
      name: tag.name,
      color: tag.color as TagColor,
      count: 0,
      createdAt: (tag.get("createdAt") as Date).toISOString(),
    };
    return ok(data, MESSAGES.tags.created, 201);
  } catch (error) {
    return handleError(error, "POST /api/tags");
  }
}
