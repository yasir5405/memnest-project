import { handleError, ok } from "@/lib/api-response";
import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import { searchSchema } from "@/lib/validators";
import { requireUser } from "@/lib/session";
import { hybridSearch } from "@/server/search";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const input = searchSchema.parse(params);
    await connectDB();
    const data = await hybridSearch(user.id, input.q, { type: input.type, tagId: input.tagId });
    return ok(data, data.mode === "keyword" ? MESSAGES.search.keywordOnly : MESSAGES.search.done);
  } catch (error) {
    return handleError(error, "GET /api/search");
  }
}
