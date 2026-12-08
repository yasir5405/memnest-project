import type { Metadata } from "next";

import { ItemDetail } from "@/components/items/item-detail";

export const metadata: Metadata = { title: "Save" };

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ItemDetail key={id} id={id} />;
}
