"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { apiFetch, queryKeys } from "@/lib/query-client";
import type { SearchResponse, StatusDTO } from "@/lib/types";

export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function useSearch(params: { q: string; type?: "note" | "link"; tagId?: string }) {
  const q = params.q.trim();
  return useQuery({
    queryKey: queryKeys.search({ ...params, q }),
    queryFn: async () => {
      const search = new URLSearchParams({ q });
      if (params.type) search.set("type", params.type);
      if (params.tagId) search.set("tagId", params.tagId);
      return (await apiFetch<SearchResponse>(`/api/search?${search}`)).data;
    },
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });
}

export function useStatus() {
  return useQuery({
    queryKey: queryKeys.status,
    queryFn: async () => (await apiFetch<StatusDTO>("/api/status")).data,
    staleTime: 5 * 60_000,
  });
}
