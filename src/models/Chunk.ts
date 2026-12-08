import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const chunkSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    itemId: { type: Schema.Types.ObjectId, ref: "Item", required: true, index: true },
    index: { type: Number, required: true },
    text: { type: String, required: true },
    embedding: { type: [Number], required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type ChunkFields = InferSchemaType<typeof chunkSchema>;

export const Chunk: Model<ChunkFields> =
  (mongoose.models.Chunk as Model<ChunkFields> | undefined) ?? mongoose.model<ChunkFields>("Chunk", chunkSchema);
