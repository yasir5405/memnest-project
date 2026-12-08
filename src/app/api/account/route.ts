import { headers } from "next/headers";

import { handleError, ok } from "@/lib/api-response";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import { requireUser } from "@/lib/session";
import { Chunk } from "@/models/Chunk";
import { Item } from "@/models/Item";
import { Tag } from "@/models/Tag";

/** Deletes every save, chunk and tag, then the user (sessions, accounts, user record). */
export async function DELETE() {
  try {
    const user = await requireUser();
    await connectDB();

    await Promise.all([
      Item.deleteMany({ userId: user.id }),
      Chunk.deleteMany({ userId: user.id }),
      Tag.deleteMany({ userId: user.id }),
    ]);

    // Clear the session cookie on this response, then remove the user via better-auth.
    try {
      await auth.api.signOut({ headers: await headers() });
    } catch {
      // The session may already be gone; deletion below still proceeds.
    }
    const ctx = await auth.$context;
    await ctx.internalAdapter.deleteUserSessions(user.id);
    await ctx.internalAdapter.deleteAccounts(user.id);
    await ctx.internalAdapter.deleteUser(user.id);

    return ok({ deleted: true }, MESSAGES.account.deleted);
  } catch (error) {
    return handleError(error, "DELETE /api/account");
  }
}
