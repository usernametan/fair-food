"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { apiFetch, REFRESH_TOKEN_KEY, TOKEN_KEY } from "@/lib/api";
import type { User, UserRole } from "@/lib/types";

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, expectedRole?: UserRole) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<User>;
  logout: () => void;
}

const Context = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const tok = localStorage.getItem(TOKEN_KEY);
    if (!tok) {
      setLoading(false);
      return;
    }
    apiFetch<User>("/api/v1/auth/me")
      .then(setUser)
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string, expectedRole?: UserRole) => {
    const data = await apiFetch<{ access_token: string; refresh_token?: string; user: User }>(
      "/api/v1/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password, expected_role: expectedRole }),
      },
      false
    );
    localStorage.setItem(TOKEN_KEY, data.access_token);
    if (data.refresh_token) localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload: Record<string, unknown>) => {
    const data = await apiFetch<{ access_token: string; refresh_token?: string; user: User }>(
      "/api/v1/auth/register",
      { method: "POST", body: JSON.stringify(payload) },
      false
    );
    localStorage.setItem(TOKEN_KEY, data.access_token);
    if (data.refresh_token) localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    setUser(null);
  };

  return (
    <Context.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </Context.Provider>
  );
}

export function useAuth() {
  const c = useContext(Context);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
