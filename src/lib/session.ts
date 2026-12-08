import "server-only";

import { headers } from "next/headers";
import { cache } from "react";

import { HttpError } from "@/lib/api-response";
import { auth, type SessionUser } from "@/lib/auth";
import { MESSAGES } from "@/lib/messages";

/** Reads and validates the current session (deduplicated per request). */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** Returns the signed-in user or throws a 401 HttpError for route handlers. */
export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new HttpError(401, MESSAGES.generic.unauthorized);
  return session.user;
}
