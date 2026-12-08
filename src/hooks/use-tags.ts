"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { TagColor } from "@/lib/constants";
import { apiFetch, queryKeys } from "@/lib/query-client";
import type { TagDTO, TagWithCountDTO } from "@/lib/types";
import type { TagInput } from "@/lib/validators";

export function useTags() {
  return useQuery({
    queryKey: queryKeys.tags,
    queryFn: async () => (await apiFetch<TagWithCountDTO[]>("/api/tags")).data,
  });
}

function useInvalidateTagViews() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: queryKeys.tags });
    void qc.invalidateQueries({ queryKey: queryKeys.items });
    void qc.invalidateQueries({ queryKey: ["item"] });
    void qc.invalidateQueries({ queryKey: ["search"] });
  };
}

export function useCreateTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: TagInput) => apiFetch<TagWithCountDTO>("/api/tags", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: ({ data }) => {
      qc.setQueryData<TagWithCountDTO[]>(queryKeys.tags, (old) =>
        old ? [...old, data].sort((a, b) => a.name.localeCompare(b.name)) : old,
      );
      void qc.invalidateQueries({ queryKey: queryKeys.tags });
    },
  });
}

export function useUpdateTag() {
  const invalidate = useInvalidateTagViews();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: { name?: string; color?: TagColor } }) =>
      apiFetch<TagDTO>(`/api/tags/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: invalidate,
  });
}

export function useDeleteTag() {
  const invalidate = useInvalidateTagViews();
  return useMutation({
    mutationFn: async (id: string) => apiFetch<{ id: string; removedFrom: number }>(`/api/tags/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });
}
