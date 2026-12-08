import { QueryClient } from "@tanstack/react-query";

import type { ApiIssue, ApiResponse } from "@/lib/api-response";
import { MESSAGES } from "@/lib/messages";

/** Error thrown by apiFetch for non-success ApiResponses. */
export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly code: number,
    public readonly issues?: ApiIssue[],
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/** fetch() wrapper that unwraps ApiResponse<T> and throws ApiClientError on failure. */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<{ data: T; message: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
    });
  } catch {
    throw new ApiClientError("You seem to be offline. Check your connection and try again.", 0);
  }

  let body: ApiResponse<T> | null = null;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    body = null;
  }

  if (!response.ok || !body?.success) {
    if (response.status === 401 && typeof window !== "undefined") {
      window.location.replace(new URL(`/sign-in?expired=1&next=${encodeURIComponent(window.location.pathname)}`, window.location.origin));
    }
    throw new ApiClientError(
      body?.error?.message ?? body?.message ?? MESSAGES.generic.error,
      body?.error?.code ?? response.status,
      body?.error?.issues,
    );
  }
  return { data: body.data as T, message: body.message };
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (error instanceof ApiClientError && error.code >= 400 && error.code < 500) return false;
          return failureCount < 2;
        },
      },
    },
  });
}

export const queryKeys = {
  items: ["items"] as const,
  itemsList: (filters: { type?: string; tagId?: string }) => ["items", "list", filters] as const,
  item: (id: string) => ["item", id] as const,
  tags: ["tags"] as const,
  search: (params: { q: string; type?: string; tagId?: string }) => ["search", params] as const,
  status: ["status"] as const,
  recent: ["items", "recent"] as const,
};
