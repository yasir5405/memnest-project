import { handleError, ok } from "@/lib/api-response";
import { env } from "@/lib/env";
import { MESSAGES } from "@/lib/messages";
import type { StatusDTO } from "@/lib/types";
import { requireUser } from "@/lib/session";

export async function GET() {
  try {
    await requireUser();
    const data: StatusDTO = { ai: env.aiEnabled, vectorBackend: env.vectorBackend, google: env.googleEnabled };
    return ok(data, MESSAGES.status.ok);
  } catch (error) {
    return handleError(error, "GET /api/status");
  }
}
