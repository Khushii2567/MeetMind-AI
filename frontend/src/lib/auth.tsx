import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import type { User } from "../types";
import { api, token } from "./api";

interface Auth {
  user: User | null;
  loading: boolean;
  signIn: (mode: "login" | "register", body: object) => Promise<void>;
  signOut: () => void;
}

const Context = createContext<Auth>(null!);
export const useAuth = () => useContext(Context);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!token.get());

  useEffect(() => {
    if (token.get()) api<User>("/api/auth/me").then(setUser).catch(() => {}).finally(() => setLoading(false));
  }, []);

  async function signIn(mode: "login" | "register", body: object) {
    const data = await api<{ token: string; user: User }>(`/api/auth/${mode}`, "POST", body);
    token.set(data.token);
    setUser(data.user);
  }
  function signOut() {
    token.clear();
    setUser(null);
  }
  return <Context.Provider value={{ user, loading, signIn, signOut }}>{children}</Context.Provider>;
}
