import { HttpError, handleError, ok, readJson } from "@/lib/api-response";
import type { TagColor } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import type { TagDTO } from "@/lib/types";
import { updateTagSchema } from "@/lib/validators";
import { requireUser } from "@/lib/session";
import { Item } from "@/models/Item";
import { Tag, type LeanTag } from "@/models/Tag";
import { toObjectId } from "@/server/items";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = updateTagSchema.parse(await readJson(request));
    await connectDB();
    const tag = await Tag.findOneAndUpdate(
      { _id: toObjectId(id, MESSAGES.tags.notFound), userId: user.id },
      { $set: input },
      { returnDocument: "after", runValidators: true },
    ).lean<LeanTag>();
    if (!tag) throw new HttpError(404, MESSAGES.tags.notFound);
    const data: TagDTO = { id: String(tag._id), name: tag.name, color: tag.color as TagColor };
    return ok(data, MESSAGES.tags.updated);
  } catch (error) {
    return handleError(error, "PATCH /api/tags/[id]");
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await connectDB();
    const _id = toObjectId(id, MESSAGES.tags.notFound);
    const result = await Tag.deleteOne({ _id, userId: user.id });
    if (result.deletedCount === 0) throw new HttpError(404, MESSAGES.tags.notFound);
    const { modifiedCount } = await Item.updateMany({ userId: user.id, tags: _id }, { $pull: { tags: _id } });
    return ok({ id, removedFrom: modifiedCount }, MESSAGES.tags.deleted);
  } catch (error) {
    return handleError(error, "DELETE /api/tags/[id]");
  }
}
