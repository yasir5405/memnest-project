import "server-only";

import type { QueryFilter } from "mongoose";

import type { MatchType, SearchResponse, SearchResultDTO } from "@/lib/types";
import { escapeRegExp } from "@/lib/utils";
import { Item, type ItemFields } from "@/models/Item";
import { embedQuery } from "@/server/embeddings";
import { isAiEnabled } from "@/server/gemini";
import { buildItemFilter, findCardsByIds, type ItemFilters } from "@/server/items";
import { serializeItem, type LeanItemWithTags, type PopulatedTag } from "@/server/serialize";
import { collapseWhitespace } from "@/server/text";
import { bestChunkPerItem, vectorSearch } from "@/server/vector-search";

export const RRF_K = 60;
/**
 * Semantic matches below this cosine similarity are dropped as unrelated.
 * Tuned on gemini-embedding-001 at 768 dims: unrelated saves score ~0.53–0.61,
 * genuinely related ones ~0.65+.
 */
export const MIN_SEMANTIC_SIMILARITY = 0.62;
/** Also drop semantic hits far below the best one for this query. */
const MAX_GAP_FROM_BEST = 0.08;
/** With vectors available, $text hits scoring below this are incidental word overlaps. */
const MIN_TEXT_SCORE_HYBRID = 1;

const STOP_WORDS = new Set(
  "a an and are as at be but by for from has have i in is it its me my of on or that the this to was what when where which who why will with you your about did do does saved save".split(
    " ",
  ),
);

export function queryTerms(q: string): string[] {
  return [
    ...new Set(
      q
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((term) => term.length >= 2 && !STOP_WORDS.has(term)),
    ),
  ];
}

/** Text around the first query-term hit, or the excerpt. */
export function keywordSnippet(item: { content?: string | null; excerpt?: string | null; ogDescription?: string | null }, terms: string[]): string {
  const sources = [item.content, item.ogDescription, item.excerpt].map((s) => collapseWhitespace(s ?? "")).filter(Boolean);
  for (const text of sources) {
    const lower = text.toLowerCase();
    let index = -1;
    for (const term of terms) {
      const found = lower.indexOf(term);
      if (found !== -1 && (index === -1 || found < index)) index = found;
    }
    if (index !== -1) {
      const start = Math.max(0, index - 80);
      const end = Math.min(text.length, index + 200);
      return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
    }
  }
  return collapseWhitespace(item.excerpt ?? "");
}

type KeywordHit = { item: LeanItemWithTags };

/** $text search plus a case-insensitive title substring match, ranked text-score first. */
export async function keywordSearch(
  userId: string,
  q: string,
  filters: ItemFilters,
  limit = 20,
  { minTextScore = 0 }: { minTextScore?: number } = {},
): Promise<KeywordHit[]> {
  const base = buildItemFilter(userId, filters);
  const terms = queryTerms(q);

  const textQuery = Item.find({ ...base, $text: { $search: q } } as QueryFilter<ItemFields>, { score: { $meta: "textScore" } })
    .sort({ score: { $meta: "textScore" } })
    .limit(limit)
    .populate<{ tags: PopulatedTag[] }>("tags", "name color")
    .lean<LeanItemWithTags[]>();

  const phrase = collapseWhitespace(q);
  const patterns = [phrase, ...terms.filter((t) => t.length >= 3)].slice(0, 6).map((p) => new RegExp(escapeRegExp(p), "i"));
  const titleQuery = Item.find({
    ...base,
    $or: patterns.flatMap((pattern) => [{ title: pattern }, { ogTitle: pattern }]),
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate<{ tags: PopulatedTag[] }>("tags", "name color")
    .lean<LeanItemWithTags[]>();

  const [rawTextHits, titleHits] = await Promise.all([textQuery, titleQuery]);
  const textHits = rawTextHits.filter((hit) => ((hit as { score?: number }).score ?? 0) >= minTextScore);

  // Whole-phrase title matches first, then text-score order, then partial title matches.
  const phraseRegex = new RegExp(escapeRegExp(phrase), "i");
  const exactTitle = titleHits.filter((i) => phraseRegex.test(i.title ?? "") || phraseRegex.test(i.ogTitle ?? ""));
  const seen = new Set<string>();
  const merged: KeywordHit[] = [];
  for (const item of [...exactTitle, ...textHits, ...titleHits]) {
    const id = String(item._id);
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push({ item });
  }
  return merged.slice(0, limit);
}

type SemanticHit = { itemId: string; score: number; text: string };

export async function semanticSearch(userId: string, q: string, k = 40): Promise<SemanticHit[]> {
  const vector = await embedQuery(q);
  const hits = await vectorSearch(userId, vector, k);
  const best = bestChunkPerItem(hits);
  const top = best[0]?.score ?? 0;
  return best
    .filter((hit) => hit.score >= MIN_SEMANTIC_SIMILARITY && hit.score >= top - MAX_GAP_FROM_BEST)
    .map((hit) => ({ itemId: hit.itemId, score: hit.score, text: hit.text }));
}

/** Keyword + vector search merged with Reciprocal Rank Fusion. */
export async function hybridSearch(userId: string, q: string, filters: ItemFilters): Promise<SearchResponse> {
  const terms = queryTerms(q);
  const keywordPromise = keywordSearch(userId, q, filters, 20, { minTextScore: isAiEnabled() ? MIN_TEXT_SCORE_HYBRID : 0 });

  let semantic: SemanticHit[] = [];
  let mode: SearchResponse["mode"] = "keyword";
  if (isAiEnabled()) {
    try {
      semantic = await semanticSearch(userId, q);
      mode = "hybrid";
    } catch (error) {
      console.error("[search] semantic search failed, using keywords only:", error);
    }
  }
  const keyword = await keywordPromise;

  type Entry = { score: number; matchType: MatchType; snippet: string; item?: LeanItemWithTags; similarity: number };
  const entries = new Map<string, Entry>();

  keyword.forEach(({ item }, rank) => {
    entries.set(String(item._id), {
      score: 1 / (RRF_K + rank + 1),
      matchType: "keyword",
      snippet: keywordSnippet(item, terms.length ? terms : [q.toLowerCase()]),
      item,
      similarity: 0,
    });
  });

  semantic.forEach((hit, rank) => {
    const rrf = 1 / (RRF_K + rank + 1);
    const existing = entries.get(hit.itemId);
    if (existing) {
      existing.score += rrf;
      existing.matchType = "both";
      existing.similarity = hit.score;
    } else {
      entries.set(hit.itemId, {
        score: rrf,
        matchType: "semantic",
        snippet: collapseWhitespace(hit.text),
        similarity: hit.score,
      });
    }
  });

  // Semantic-only hits still need their cards, loaded with the type/tag filters applied.
  const missing = [...entries.entries()].filter(([, e]) => !e.item).map(([id]) => id);
  const loaded = await findCardsByIds(userId, missing, filters);
  const loadedById = new Map(loaded.map((item) => [String(item._id), item]));

  const results: SearchResultDTO[] = [];
  for (const [id, entry] of entries) {
    const item = entry.item ?? loadedById.get(id);
    if (!item) continue; // filtered out by type/tag, or deleted
    const snippet = entry.snippet.length > 320 ? `${entry.snippet.slice(0, 319).trimEnd()}…` : entry.snippet;
    results.push({ ...serializeItem(item), snippet, matchType: entry.matchType, score: entry.score });
  }
  results.sort((a, b) => b.score - a.score);
  return { results: results.slice(0, 20), mode };
}
