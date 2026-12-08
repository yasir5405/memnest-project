"use client";

import { createContext, useContext, useState } from "react";

export type ShellUser = { id: string; name: string; email: string; image: string | null };

const UserContext = createContext<{ user: ShellUser; setUser: (u: ShellUser) => void } | null>(null);

export function UserProvider({ user: initial, children }: { user: ShellUser; children: React.ReactNode }) {
  const [user, setUser] = useState(initial);
  return <UserContext.Provider value={{ user, setUser }}>{children}</UserContext.Provider>;
}

export function useCurrentUser() {
  const value = useContext(UserContext);
  if (!value) throw new Error("useCurrentUser must be used inside <UserProvider>");
  return value;
}
