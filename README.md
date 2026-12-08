# Memnest

A personal "second brain": save notes and links, then find them by meaning. Links are enriched (title, thumbnail, readable text), every save is chunked and embedded, search is hybrid (keyword + vector, merged with Reciprocal Rank Fusion), and **Ask** writes answers only from your saves with inline `[n]` citations.

## Stack

Next.js 16 (App Router, TypeScript strict) · pnpm · Tailwind CSS v4 + shadcn/ui · MongoDB + Mongoose · better-auth (MongoDB adapter, email/password + Google) · TanStack Query · React Hook Form + Zod · Google Gemini (`@google/genai`) · open-graph-scraper + @extractus/article-extractor · sonner · next-themes · date-fns

## Setup

```bash
pnpm install
cp .env.example .env.local   # fill in MONGODB_URI, BETTER_AUTH_SECRET, GEMINI_API_KEY
pnpm seed                    # demo account: demo@memnest.app / demo12345
pnpm dev
```

MongoDB: use MongoDB Atlas (free tier works), or a local server (`docker run -d -p 27017:27017 mongo:8`).

Scripts: `pnpm dev`, `pnpm build`, `pnpm start`, `pnpm lint`, `pnpm typecheck`, `pnpm seed`, `pnpm atlas:index`.

## Environment variables

See `.env.example`. Required: `MONGODB_URI`, `BETTER_AUTH_SECRET`. Everything else is optional.

| Variable | Purpose |
| --- | --- |
| `BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` | Public URL. On Vercel, set to your production URL. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google sign-in (button hidden if missing). Redirect URI: `{BETTER_AUTH_URL}/api/auth/callback/google`. |
| `GEMINI_API_KEY` | Turns on semantic search, Ask, AI titles and tag suggestions. |
| `GEMINI_EMBEDDING_MODEL` | Default `gemini-embedding-001`. |
| `GEMINI_CHAT_MODEL` | Default `gemini-3.5-flash-lite` (fast, free-tier friendly). |
| `EMBEDDING_DIMENSIONS` | Default `768`. |
| `ATLAS_VECTOR_SEARCH` / `ATLAS_VECTOR_INDEX` | Use Atlas `$vectorSearch` instead of in-app similarity. |

## Deploying to Vercel

1. Import the repo, framework preset Next.js.
2. Add the env vars above (`BETTER_AUTH_URL` = your Vercel URL).
3. In Atlas → Network Access, allow `0.0.0.0/0` (Vercel IPs are dynamic).
4. Deploy. Background processing runs with `after()`; routes set `maxDuration = 60`.

## Atlas Vector Search

Run `pnpm atlas:index` (or create it in the Atlas UI on the `chunks` collection) with `scripts/atlas-vector-index.json`:

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
    { "type": "filter", "path": "userId" }
  ]
}
```

Then set `ATLAS_VECTOR_SEARCH=true`. Without it, similarity is computed in the app over the user's chunks: exact and fine for personal nests (thousands of chunks), but it loads every chunk per query, so use Atlas at larger scale.

## AI degradation

Without `GEMINI_API_KEY` the app stays fully usable: saving, editing, tags and link enrichment work; search is keyword-only with a "Keyword search (AI off)" badge; Ask shows a disabled state; note titles fall back to the first ~8 words; tag suggestions are skipped.

## Architecture

**Capture → enrich → chunk/embed → hybrid retrieval → cited answers**

1. `POST /api/items` validates with the shared Zod schemas, stores the save as `pending`, returns `201`, then runs `processItem` in `after()`.
2. `src/server/enrich.ts`: YouTube and X via oEmbed, images directly, everything else via open-graph-scraper + article-extractor. All fetches go through an SSRF guard (no private/loopback/link-local hosts, re-checked on each redirect) with a 10s timeout.
3. `src/server/embeddings.ts`: ~220-word chunks with 40-word overlap, Gemini embeddings (`RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY`), L2-normalized, retried on 429/5xx.
4. `src/server/search.ts`: MongoDB `$text` + title substring matches, fused with vector hits via RRF (k = 60). Semantic-only hits below cosine 0.62 are dropped.
5. `src/server/ask.ts` + `POST /api/ask`: fused chunk retrieval (max 2 per save), strict grounded prompt, NDJSON stream (`sources` first, then `delta`s, then a citation-verified `done`).

Every query is scoped by the better-auth `userId`; other users' ids return 404.
