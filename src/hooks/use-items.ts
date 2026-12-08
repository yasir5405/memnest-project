"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";

import type { ItemDetailDTO, ItemDTO, ItemsPage } from "@/lib/types";
import { apiFetch, queryKeys } from "@/lib/query-client";
import { hostnameOf, siteNameFromUrl } from "@/lib/utils";
import type { CreateItemInput, UpdateItemInput } from "@/lib/validators";

export type FeedFilters = { type?: "note" | "link"; tagId?: string };

export const isWorking = (item: Pick<ItemDTO, "status">) => item.status === "pending" || item.status === "processing";

function listUrl(filters: FeedFilters, cursor: string | null, limit = 20) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (filters.type) params.set("type", filters.type);
  if (filters.tagId) params.set("tagId", filters.tagId);
  if (cursor) params.set("cursor", cursor);
  return `/api/items?${params}`;
}

export function useItemsFeed(filters: FeedFilters) {
  return useInfiniteQuery({
    queryKey: queryKeys.itemsList(filters),
    queryFn: async ({ pageParam }) => (await apiFetch<ItemsPage>(listUrl(filters, pageParam))).data,
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    // Poll while anything on screen is still being filed.
    refetchInterval: (query) => (query.state.data?.pages.some((p) => p.items.some(isWorking)) ? 2000 : false),
  });
}

/** Up to 50 most recent saves: used by the command palette and search suggestions. */
export function useRecentItems(enabled = true) {
  return useQuery({
    queryKey: queryKeys.recent,
    queryFn: async () => (await apiFetch<ItemsPage>(listUrl({}, null, 50))).data.items,
    enabled,
    staleTime: 60_000,
  });
}

export function useItem(id: string) {
  return useQuery({
    queryKey: queryKeys.item(id),
    queryFn: async () => (await apiFetch<ItemDetailDTO>(`/api/items/${id}`)).data,
    refetchInterval: (query) => (query.state.data && isWorking(query.state.data) ? 2000 : false),
  });
}

/* ------------------------------------------------------------------ */
/* Cache helpers                                                       */
/* ------------------------------------------------------------------ */

type FeedData = InfiniteData<ItemsPage, string | null>;

function forEachFeed(qc: QueryClient, update: (data: FeedData, filters: FeedFilters) => FeedData | undefined) {
  for (const [key, data] of qc.getQueriesData<FeedData>({ queryKey: ["items", "list"] })) {
    if (!data) continue;
    const filters = (key[2] ?? {}) as FeedFilters;
    const next = update(data, filters);
    if (next) qc.setQueryData(key, next);
  }
}

/** Replaces a card everywhere it's cached (feeds and detail). */
export function patchItemInCaches(qc: QueryClient, item: ItemDTO) {
  forEachFeed(qc, (data) => ({
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((existing) => (existing.id === item.id ? { ...existing, ...item, content: undefined } : existing)),
    })),
  }));
  qc.setQueryData<ItemDetailDTO>(queryKeys.item(item.id), (old) =>
    old ? { ...old, ...item, content: item.content ?? old.content, related: old.related } : old,
  );
}

function removeItemFromCaches(qc: QueryClient, id: string) {
  forEachFeed(qc, (data) => ({
    ...data,
    pages: data.pages.map((page) => ({ ...page, items: page.items.filter((item) => item.id !== id) })),
  }));
}

function insertAtTop(data: FeedData, item: ItemDTO): FeedData {
  const [first, ...rest] = data.pages;
  if (!first) return data;
  const firstUnpinned = first.items.findIndex((existing) => !existing.pinned);
  const index = firstUnpinned === -1 ? first.items.length : firstUnpinned;
  const items = [...first.items.slice(0, index), item, ...first.items.slice(index)];
  return { ...data, pages: [{ ...first, items }, ...rest] };
}

/* ------------------------------------------------------------------ */
/* Mutations                                                           */
/* ------------------------------------------------------------------ */

let optimisticCounter = 0;

function optimisticItem(input: CreateItemInput): ItemDTO {
  const now = new Date().toISOString();
  const isNote = input.type === "note";
  const url = input.type === "link" ? input.sourceUrl : null;
  return {
    id: `optimistic-${++optimisticCounter}`,
    type: input.type,
    title: input.title ?? null,
    titleSource: input.title ? "user" : null,
    excerpt: isNote ? input.content.slice(0, 240) : "",
    sourceUrl: url,
    ogTitle: url ? hostnameOf(url) : null,
    ogDescription: null,
    thumbnailUrl: null,
    siteName: url ? siteNameFromUrl(url) : null,
    faviconUrl: null,
    author: null,
    mediaType: url ? "article" : null,
    status: "pending",
    processingError: null,
    tags: [],
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function useCreateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateItemInput) => apiFetch<ItemDTO>("/api/items", { method: "POST", body: JSON.stringify(input) }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: ["items", "list"] });
      const optimistic = optimisticItem(input);
      forEachFeed(qc, (data, filters) =>
        !filters.tagId && (!filters.type || filters.type === input.type) ? insertAtTop(data, optimistic) : undefined,
      );
      return { optimisticId: optimistic.id };
    },
    onSuccess: ({ data }, _input, context) => {
      forEachFeed(qc, (feed) => ({
        ...feed,
        pages: feed.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => (item.id === context?.optimisticId ? data : item)),
        })),
      }));
    },
    onError: (_error, _input, context) => {
      if (context?.optimisticId) removeItemFromCaches(qc, context.optimisticId);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.items });
      void qc.invalidateQueries({ queryKey: queryKeys.tags });
    },
  });
}

export function useUpdateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateItemInput }) =>
      apiFetch<ItemDTO>(`/api/items/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: ({ data }, { input }) => {
      patchItemInCaches(qc, data);
      if (input.pinned !== undefined || input.tagIds !== undefined) {
        void qc.invalidateQueries({ queryKey: queryKeys.items });
      }
      if (input.tagIds !== undefined) void qc.invalidateQueries({ queryKey: queryKeys.tags });
      void qc.invalidateQueries({ queryKey: ["search"] });
    },
  });
}

export function useDeleteItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => apiFetch<{ id: string }>(`/api/items/${id}`, { method: "DELETE" }),
    onSuccess: (_result, id) => {
      removeItemFromCaches(qc, id);
      qc.removeQueries({ queryKey: queryKeys.item(id) });
      void qc.invalidateQueries({ queryKey: queryKeys.items });
      void qc.invalidateQueries({ queryKey: queryKeys.tags });
      void qc.invalidateQueries({ queryKey: ["search"] });
      void qc.invalidateQueries({ queryKey: ["item"] });
    },
  });
}

export function useReprocessItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => apiFetch<ItemDTO>(`/api/items/${id}/reprocess`, { method: "POST" }),
    onSuccess: ({ data }) => {
      patchItemInCaches(qc, data);
      void qc.invalidateQueries({ queryKey: queryKeys.items });
      void qc.invalidateQueries({ queryKey: queryKeys.item(data.id) });
    },
  });
}
