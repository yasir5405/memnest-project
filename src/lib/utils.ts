export { cn } from "cn";

/** Up to two uppercase initials; empty string for empty input. */
export function getInitials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0]!.charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1]!.charAt(0) : "";
  return (first + last).toUpperCase();
}

export function getFirstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

export function hostnameOf(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

const TWO_LEVEL_SUFFIXES = new Set(["co", "com", "org", "net", "ac", "gov", "edu"]);

/** "medium.com" → "Medium", "en.wikipedia.org" → "Wikipedia", "bbc.co.uk" → "Bbc". */
export function siteNameFromUrl(url: string): string {
  const host = hostnameOf(url);
  if (!host) return "";
  const labels = host.split(".");
  let name = labels[0] ?? host;
  if (labels.length >= 2) {
    name = labels[labels.length - 2]!;
    if (labels.length >= 3 && TWO_LEVEL_SUFFIXES.has(name) && labels[labels.length - 1]!.length === 2) {
      name = labels[labels.length - 3]!;
    }
  }
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Display title for a save: user/AI title, then the page title, then the URL host. */
export function displayTitle(item: {
  title: string | null;
  ogTitle: string | null;
  type: string;
  excerpt: string;
  sourceUrl: string | null;
}): string {
  return (
    item.title?.trim() ||
    item.ogTitle?.trim() ||
    (item.type === "link" ? hostnameOf(item.sourceUrl) : item.excerpt.split(/\s+/).slice(0, 8).join(" ")) ||
    "Untitled"
  );
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
