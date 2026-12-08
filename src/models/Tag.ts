import mongoose, { Schema, type InferSchemaType, type Model, type Types } from "mongoose";

import { TAG_COLORS } from "@/lib/constants";

export const TAG_COLLATION = { locale: "en", strength: 2 } as const;

const tagSchema = new Schema(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 32 },
    color: { type: String, enum: TAG_COLORS, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Case-insensitive uniqueness per user ("Books" and "books" are the same tag).
tagSchema.index({ userId: 1, name: 1 }, { unique: true, collation: TAG_COLLATION });

export type TagFields = InferSchemaType<typeof tagSchema>;
export type LeanTag = TagFields & { _id: Types.ObjectId; createdAt: Date };

export const Tag: Model<TagFields> =
  (mongoose.models.Tag as Model<TagFields> | undefined) ?? mongoose.model<TagFields>("Tag", tagSchema);
