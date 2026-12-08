import type { Metadata } from "next";

import { TagsManager } from "@/components/tags/tags-manager";

export const metadata: Metadata = { title: "Tags" };

export default function TagsPage() {
  return <TagsManager />;
}
