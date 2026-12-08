import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { getSession } from "@/lib/session";

export default async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  // The proxy only checks that a cookie exists; this validates the session for real.
  const session = await getSession();
  if (!session) {
    const path = (await headers()).get("x-pathname") ?? "/app";
    redirect(`/sign-in?expired=1&next=${encodeURIComponent(path.startsWith("/app") ? path : "/app")}`);
  }
  const { user } = session;
  return (
    <AppShell user={{ id: user.id, name: user.name, email: user.email, image: user.image ?? null }}>{children}</AppShell>
  );
}
