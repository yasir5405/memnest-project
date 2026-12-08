/** Client-safe constants shared by the UI and the server. */

export const TAG_COLORS = ["clay", "sage", "sky", "plum", "sand", "rose", "teal", "slate"] as const;
export type TagColor = (typeof TAG_COLORS)[number];

/** Hex values chosen to read well on both the paper-light and the ink-dark theme. */
export const TAG_COLOR_HEX: Record<TagColor, string> = {
  clay: "#c0785a",
  sage: "#7f9a74",
  sky: "#5f8fb8",
  plum: "#9271a3",
  sand: "#c49a4e",
  rose: "#c46d7f",
  teal: "#4f9389",
  slate: "#7a8592",
};

/** Picks a random palette color (used for tags created on the fly). */
export function randomTagColor(): TagColor {
  return TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)]!;
}

export const ITEM_TYPES = ["note", "link"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const MEDIA_TYPES = ["article", "video", "tweet", "image", "other"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const ITEM_STATUSES = ["pending", "processing", "ready", "failed"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const TITLE_SOURCES = ["user", "ai", "fallback"] as const;
export type TitleSource = (typeof TITLE_SOURCES)[number];

export const NOT_FOUND_ANSWER = "I couldn't find that in your nest.";

export const DEMO_ACCOUNT = {
  email: "demo@memnest.app",
  password: "demo12345",
  name: "Ayaan Rao",
} as const;
