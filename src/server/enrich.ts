import "server-only";

import { extractFromHtml } from "@extractus/article-extractor";
import ogs from "open-graph-scraper";

import type { MediaType } from "@/lib/constants";
import { MESSAGES } from "@/lib/messages";
import { siteNameFromUrl } from "@/lib/utils";
import { FetchTimeoutError, UnsafeUrlError, fetchJson, readTextCapped, safeFetch } from "@/server/ssrf";
import { collapseWhitespace, decodeEntities, htmlToText, normalizeWhitespace, truncate } from "@/server/text";

export const MAX_CONTENT_CHARS = 50_000;

export type Enrichment = {
  ogTitle: string | null;
  ogDescription: string | null;
  thumbnailUrl: string | null;
  siteName: string | null;
  faviconUrl: string | null;
  author: string | null;
  mediaType: MediaType;
  content: string;
};

/** An enrichment failure with a short, human-readable reason for the card. */
export class EnrichError extends Error {
  constructor(public readonly userMessage: string, cause?: unknown) {
    super(userMessage, { cause });
    this.name = "EnrichError";
  }
}

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;

function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

export function isYouTube(url: string): boolean {
  const host = hostOf(url);
  return host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be" || host === "music.youtube.com";
}

export function isTwitter(url: string): boolean {
  const host = hostOf(url);
  return host === "x.com" || host === "twitter.com" || host === "mobile.twitter.com" || host === "mobile.x.com";
}

export function isImageUrl(url: string): boolean {
  return IMAGE_EXT.test(new URL(url).pathname);
}

/** Best guess at media type before enrichment runs, so cards render the right variant immediately. */
export function guessMediaType(url: string): MediaType {
  if (isYouTube(url)) return "video";
  if (isTwitter(url)) return "tweet";
  if (isImageUrl(url)) return "image";
  return "article";
}

function resolveUrl(maybeRelative: string | null | undefined, base: string): string | null {
  if (!maybeRelative) return null;
  try {
    const resolved = new URL(maybeRelative.trim(), base);
    return resolved.protocol === "http:" || resolved.protocol === "https:" ? resolved.toString() : null;
  } catch {
    return null;
  }
}

function clean(text: string | null | undefined, max = 500): string | null {
  if (!text) return null;
  const value = collapseWhitespace(decodeEntities(text));
  return value ? truncate(value, max) : null;
}

function capContent(text: string): string {
  return text.length > MAX_CONTENT_CHARS ? text.slice(0, MAX_CONTENT_CHARS) : text;
}

function toEnrichError(error: unknown): EnrichError {
  if (error instanceof EnrichError) return error;
  if (error instanceof UnsafeUrlError) return new EnrichError(MESSAGES.processing.unsafeUrl, error);
  if (error instanceof FetchTimeoutError) return new EnrichError(MESSAGES.processing.timeout, error);
  return new EnrichError(MESSAGES.processing.enrichFailed, error);
}

/* ------------------------------------------------------------------ */
/* Generic pages                                                       */
/* ------------------------------------------------------------------ */

type PageMeta = {
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  ogSiteName: string | null;
  favicon: string | null;
  author: string | null;
};

async function readMetadata(html: string, pageUrl: string): Promise<PageMeta> {
  try {
    const { result } = await ogs({ html });
    return {
      ogTitle: clean(result.ogTitle ?? result.twitterTitle ?? result.dcTitle, 300),
      ogDescription: clean(result.ogDescription ?? result.twitterDescription ?? result.dcDescription, 600),
      ogImage: resolveUrl(result.ogImage?.[0]?.url ?? result.twitterImage?.[0]?.url, pageUrl),
      ogSiteName: clean(result.ogSiteName, 80),
      favicon: resolveUrl(result.favicon, pageUrl),
      author: clean(result.author ?? result.articleAuthor, 120),
    };
  } catch {
    return { ogTitle: null, ogDescription: null, ogImage: null, ogSiteName: null, favicon: null, author: null };
  }
}

function titleFromHtml(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return clean(match?.[1], 300);
}

async function enrichPage(sourceUrl: string): Promise<Enrichment> {
  return safeFetch(sourceUrl, async (response, finalUrl) => {
    if (!response.ok) throw new EnrichError(`That page answered with an error (${response.status}).`);
    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    const origin = new URL(finalUrl).origin;

    if (contentType.startsWith("image/")) {
      await response.body?.cancel().catch(() => undefined);
      return {
        ogTitle: decodeURIComponent(new URL(finalUrl).pathname.split("/").pop() || "") || null,
        ogDescription: null,
        thumbnailUrl: sourceUrl,
        siteName: siteNameFromUrl(finalUrl),
        faviconUrl: `${origin}/favicon.ico`,
        author: null,
        mediaType: "image",
        content: "",
      };
    }

    if (contentType && !contentType.includes("html") && !contentType.includes("xml")) {
      await response.body?.cancel().catch(() => undefined);
      return {
        ogTitle: decodeURIComponent(new URL(finalUrl).pathname.split("/").pop() || "") || hostOf(finalUrl),
        ogDescription: null,
        thumbnailUrl: null,
        siteName: siteNameFromUrl(finalUrl),
        faviconUrl: `${origin}/favicon.ico`,
        author: null,
        mediaType: "other",
        content: "",
      };
    }

    const html = await readTextCapped(response);
    const meta = await readMetadata(html, finalUrl);

    let articleText = "";
    let articleTitle: string | null = null;
    let articleAuthor: string | null = null;
    let articleImage: string | null = null;
    try {
      const article = await extractFromHtml(html, finalUrl);
      if (article?.content) articleText = htmlToText(article.content);
      articleTitle = clean(article?.title, 300);
      articleAuthor = clean(article?.author, 120);
      articleImage = resolveUrl(article?.image, finalUrl);
    } catch {
      // Readability can choke on unusual markup; metadata alone is still useful.
    }

    const content = normalizeWhitespace(articleText || meta.ogDescription || "");
    return {
      ogTitle: meta.ogTitle ?? articleTitle ?? titleFromHtml(html),
      ogDescription: meta.ogDescription,
      thumbnailUrl: meta.ogImage ?? articleImage,
      siteName: meta.ogSiteName ?? siteNameFromUrl(finalUrl),
      faviconUrl: meta.favicon ?? `${origin}/favicon.ico`,
      author: meta.author ?? articleAuthor,
      mediaType: "article",
      content: capContent(content),
    };
  });
}

/* ------------------------------------------------------------------ */
/* YouTube                                                             */
/* ------------------------------------------------------------------ */

type YouTubeOEmbed = { title?: string; author_name?: string; thumbnail_url?: string };

async function enrichYouTube(sourceUrl: string): Promise<Enrichment> {
  const oembed = await fetchJson<YouTubeOEmbed>(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(sourceUrl)}&format=json`,
  );

  // The description lives only on the watch page; it's a bonus, so failures are ignored.
  let description: string | null = null;
  try {
    description = await safeFetch(
      sourceUrl,
      async (response, finalUrl) => (response.ok ? (await readMetadata(await readTextCapped(response), finalUrl)).ogDescription : null),
      { timeoutMs: 6_000 },
    );
  } catch {
    description = null;
  }

  const title = clean(oembed.title, 300);
  const author = clean(oembed.author_name, 120);
  return {
    ogTitle: title,
    ogDescription: description,
    thumbnailUrl: oembed.thumbnail_url ?? null,
    siteName: "YouTube",
    faviconUrl: "https://www.youtube.com/favicon.ico",
    author,
    mediaType: "video",
    content: [title, author ? `by ${author}` : null, description].filter(Boolean).join("\n\n"),
  };
}

/* ------------------------------------------------------------------ */
/* X / Twitter                                                         */
/* ------------------------------------------------------------------ */

type TwitterOEmbed = { html?: string; author_name?: string; author_url?: string };

export function tweetTextFromOEmbedHtml(html: string): string {
  const paragraph = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? html;
  return normalizeWhitespace(decodeEntities(paragraph.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")));
}

async function enrichTweet(sourceUrl: string): Promise<Enrichment> {
  const oembed = await fetchJson<TwitterOEmbed>(
    `https://publish.twitter.com/oembed?url=${encodeURIComponent(sourceUrl)}&omit_script=true&dnt=true`,
  );
  const text = oembed.html ? tweetTextFromOEmbedHtml(oembed.html) : "";
  if (!text) throw new EnrichError("We couldn't read that post.");
  const author = clean(oembed.author_name, 120);
  return {
    ogTitle: truncate(collapseWhitespace(text), 120),
    ogDescription: null,
    thumbnailUrl: null,
    siteName: "X",
    faviconUrl: "https://abs.twimg.com/favicons/twitter.3.ico",
    author,
    mediaType: "tweet",
    content: capContent(text),
  };
}

/* ------------------------------------------------------------------ */

/** Fetches metadata and readable text for a saved link. Throws EnrichError. */
export async function enrichLink(sourceUrl: string): Promise<Enrichment> {
  try {
    if (isYouTube(sourceUrl)) return await enrichYouTube(sourceUrl);
    if (isTwitter(sourceUrl)) return await enrichTweet(sourceUrl);
    if (isImageUrl(sourceUrl)) {
      return {
        ogTitle: decodeURIComponent(new URL(sourceUrl).pathname.split("/").pop() || "") || null,
        ogDescription: null,
        thumbnailUrl: sourceUrl,
        siteName: siteNameFromUrl(sourceUrl),
        faviconUrl: `${new URL(sourceUrl).origin}/favicon.ico`,
        author: null,
        mediaType: "image",
        content: "",
      };
    }
    return await enrichPage(sourceUrl);
  } catch (error) {
    throw toEnrichError(error);
  }
}
