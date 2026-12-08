import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { MESSAGES } from "@/lib/messages";

export type ApiIssue = { path: string; message: string };

export type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T | null;
  error?: { message: string; code: number; issues?: ApiIssue[] };
};

/** Thrown inside route handlers to short-circuit with a given status. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly issues?: ApiIssue[],
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function ok<T>(data: T, message: string, status = 200) {
  return NextResponse.json<ApiResponse<T>>({ success: true, message, data }, { status });
}

export function fail(message: string, code: number, issues?: ApiIssue[]) {
  return NextResponse.json<ApiResponse<null>>(
    { success: false, message, data: null, error: { message, code, ...(issues ? { issues } : {}) } },
    { status: code },
  );
}

export function zodIssues(error: ZodError): ApiIssue[] {
  return error.issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message }));
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code: unknown }).code === 11000;
}

/** Maps any thrown error onto the ApiResponse shape. */
export function handleError(error: unknown, context: string) {
  if (error instanceof HttpError) return fail(error.message, error.status, error.issues);
  if (error instanceof ZodError) return fail(MESSAGES.generic.invalid, 400, zodIssues(error));
  if (isDuplicateKeyError(error)) return fail(MESSAGES.tags.duplicate, 409);
  console.error(`[api] ${context} failed:`, error);
  return fail(MESSAGES.generic.error, 500);
}

/** Parses a JSON body, turning malformed JSON into a 400. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "We couldn't read that request.");
  }
}
