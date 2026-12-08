import { z } from "zod";

import { TAG_COLORS } from "@/lib/constants";

/* ------------------------------------------------------------------ */
/* Link detection                                                      */
/* ------------------------------------------------------------------ */

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;
const SCHEME = /^https?:\/\//i;

/**
 * Turns user input into a canonical https URL, or returns null when the input
 * is not a single URL. Accepts `https://…`, `http://…`, `www.example.com/…`
 * and `example.com/path` (bare domains need a path or a `www.` prefix, so
 * things like "node.js" stay notes).
 */
export function normalizeUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;

  let candidate: string;
  if (SCHEME.test(text)) {
    candidate = text;
  } else {
    if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/]+:\d/.test(text)) return null; // other schemes (mailto:, ftp:)
    const hasPath = /^[^/?#]+[/?#]/.test(text);
    if (!hasPath && !/^www\./i.test(text)) return null;
    candidate = `https://${text}`;
  }

  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (!HOSTNAME.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** True only when the whole trimmed input is a single URL with no spaces. */
export function isLink(text: string): boolean {
  return normalizeUrl(text) !== null;
}

/** Looks like the user meant a link (starts with a scheme, no spaces) but it doesn't parse. */
export function isBrokenLink(text: string): boolean {
  const t = text.trim();
  return SCHEME.test(t) && !/\s/.test(t) && normalizeUrl(t) === null;
}

/* ------------------------------------------------------------------ */
/* Schemas                                                             */
/* ------------------------------------------------------------------ */

export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, "That id doesn't look right.");

export const captureSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Write something first.")
    .max(20_000, "That's a lot. Keep it under 20,000 characters.")
    .refine((v) => !isBrokenLink(v), "That link doesn't look quite right."),
});
export type CaptureInput = z.infer<typeof captureSchema>;

const titleField = z.string().trim().max(160, "Keep titles under 160 characters.");

export const createItemSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("note"),
    content: z
      .string()
      .trim()
      .min(1, "Write something first.")
      .max(20_000, "That's a lot. Keep it under 20,000 characters."),
    title: titleField.optional(),
  }),
  z.object({
    type: z.literal("link"),
    sourceUrl: z
      .string()
      .trim()
      .min(1, "Paste a link first.")
      .refine((v) => normalizeUrl(v) !== null, "That link doesn't look quite right.")
      .transform((v) => normalizeUrl(v) as string),
    title: titleField.optional(),
  }),
]);
export type CreateItemInput = z.input<typeof createItemSchema>;

export const updateItemSchema = z
  .object({
    title: titleField.nullable().optional(),
    content: z
      .string()
      .trim()
      .min(1, "A note can't be empty.")
      .max(20_000, "That's a lot. Keep it under 20,000 characters.")
      .optional(),
    pinned: z.boolean().optional(),
    tagIds: z.array(objectIdSchema).max(20, "Up to 20 tags per save.").optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to update.");
export type UpdateItemInput = z.infer<typeof updateItemSchema>;

export const tagNameSchema = z
  .string()
  .trim()
  .min(1, "Give the tag a name.")
  .max(32, "Keep tag names under 32 characters.");

export const tagSchema = z.object({
  name: tagNameSchema,
  color: z.enum(TAG_COLORS, { error: "Pick one of the colors." }),
});
export type TagInput = z.infer<typeof tagSchema>;

export const updateTagSchema = tagSchema
  .partial()
  .refine((v) => v.name !== undefined || v.color !== undefined, "Nothing to update.");

export const searchSchema = z.object({
  q: z.string().trim().min(1, "Type something to search for.").max(500, "Keep searches under 500 characters."),
  type: z.enum(["note", "link"]).optional(),
  tagId: objectIdSchema.optional(),
});
export type SearchInput = z.infer<typeof searchSchema>;

export const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Ask something first.")
    .max(1000, "Keep questions under 1,000 characters."),
});
export type AskInput = z.infer<typeof askSchema>;

export const listItemsSchema = z.object({
  type: z.enum(["note", "link"]).optional(),
  tagId: objectIdSchema.optional(),
  pinned: z.enum(["true", "false"]).optional(),
  cursor: z
    .string()
    .regex(/^\d+\.[a-f0-9]{24}$/i, "Invalid cursor.")
    .optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Tell us your name.").max(80, "That name is a bit long."),
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
  password: z.string().min(8, "Use at least 8 characters.").max(128, "Keep it under 128 characters."),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
  password: z.string().min(1, "Enter your password."),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const profileSchema = z.object({
  name: z.string().trim().min(1, "Tell us your name.").max(80, "That name is a bit long."),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const deleteAccountSchema = z.object({
  confirm: z.literal("DELETE", { error: "Type DELETE to confirm." }),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
