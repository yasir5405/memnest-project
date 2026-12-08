import type { ItemStatus, ItemType, MediaType, TagColor, TitleSource } from "@/lib/constants";

/** Shapes returned by the API. Shared by route handlers and the client. */

export type TagDTO = {
  id: string;
  name: string;
  color: TagColor;
};

export type TagWithCountDTO = TagDTO & { count: number; createdAt: string };

export type ItemDTO = {
  id: string;
  type: ItemType;
  title: string | null;
  titleSource: TitleSource | null;
  excerpt: string;
  /** Only present on the detail endpoint. */
  content?: string;
  sourceUrl: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  thumbnailUrl: string | null;
  siteName: string | null;
  faviconUrl: string | null;
  author: string | null;
  mediaType: MediaType | null;
  status: ItemStatus;
  processingError: string | null;
  tags: TagDTO[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ItemDetailDTO = ItemDTO & { content: string; related: ItemDTO[] };

export type ItemsPage = { items: ItemDTO[]; nextCursor: string | null };

export type MatchType = "keyword" | "semantic" | "both";

export type SearchResultDTO = ItemDTO & { snippet: string; matchType: MatchType; score: number };

export type SearchResponse = { results: SearchResultDTO[]; mode: "hybrid" | "keyword" };

export type AskSource = {
  n: number;
  itemId: string;
  title: string;
  siteName: string | null;
  type: ItemType;
  mediaType: MediaType | null;
  snippet: string;
};

/** NDJSON events streamed by POST /api/ask, one JSON object per line. */
export type AskEvent =
  | { type: "sources"; sources: AskSource[] }
  | { type: "delta"; text: string }
  | { type: "done"; answer: string; notFound: boolean }
  | { type: "error"; message: string };

export type StatusDTO = { ai: boolean; vectorBackend: "atlas" | "local"; google: boolean };
