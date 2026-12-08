import mongoose, { Schema, type HydratedDocument, type InferSchemaType, type Model, type Types } from "mongoose";

import { ITEM_STATUSES, ITEM_TYPES, MEDIA_TYPES, TITLE_SOURCES } from "@/lib/constants";

const itemSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    type: { type: String, enum: ITEM_TYPES, required: true },
    title: { type: String, default: null, maxlength: 200 },
    titleSource: { type: String, enum: [...TITLE_SOURCES, null], default: null },
    content: { type: String, default: "" },
    excerpt: { type: String, default: "" },

    sourceUrl: { type: String, default: null },
    ogTitle: { type: String, default: null },
    ogDescription: { type: String, default: null },
    thumbnailUrl: { type: String, default: null },
    siteName: { type: String, default: null },
    faviconUrl: { type: String, default: null },
    author: { type: String, default: null },
    mediaType: { type: String, enum: [...MEDIA_TYPES, null], default: null },

    status: { type: String, enum: ITEM_STATUSES, default: "pending" },
    processingError: { type: String, default: null },
    /** Identifies the latest processing run so overlapping runs never clobber each other. */
    processingToken: { type: String, default: null, select: false },

    tags: [{ type: Schema.Types.ObjectId, ref: "Tag" }],
    pinned: { type: Boolean, default: false },
  },
  { timestamps: true },
);

itemSchema.index({ userId: 1, createdAt: -1 });
itemSchema.index({ userId: 1, type: 1, createdAt: -1 });
itemSchema.index({ userId: 1, tags: 1 });
itemSchema.index(
  { title: "text", ogTitle: "text", ogDescription: "text", content: "text" },
  {
    name: "item_text_index",
    weights: { title: 10, ogTitle: 8, ogDescription: 3, content: 1 },
    default_language: "english",
    language_override: "textSearchLanguage",
  },
);

export type ItemFields = InferSchemaType<typeof itemSchema>;
export type ItemDoc = HydratedDocument<ItemFields>;
export type LeanItem = ItemFields & { _id: Types.ObjectId; createdAt: Date; updatedAt: Date };

export const Item: Model<ItemFields> =
  (mongoose.models.Item as Model<ItemFields> | undefined) ?? mongoose.model<ItemFields>("Item", itemSchema);
