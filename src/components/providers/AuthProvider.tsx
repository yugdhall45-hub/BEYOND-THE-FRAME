"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { NotificationItem, Profile } from "@/lib/types";

interface AuthContextValue {
  user: Profile | null;
  mode: "supabase" | "postgres" | "remote" | "local";
  loading: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  refreshSession: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  mode: "local",
  loading: true,
  notifications: [],
  unreadCount: 0,
  refreshSession: async () => {},
  refreshNotifications: async () => {},
  markAllNotificationsRead: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [mode, setMode] = useState<"supabase" | "postgres" | "remote" | "local">("local");
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unread_count ?? 0);
    } catch {
      // Ignore silent background poll error
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const data = await res.json();
      setUser(data.user ?? null);
      if (data.mode) setMode(data.mode);
      if (data.user) {
        await refreshNotifications();
      } else {
        setNotifications([]);
        setUnreadCount(0);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then(async (data) => {
        if (!active) return;
        setUser(data.user ?? null);
        if (data.mode) setMode(data.mode);
        if (data.user) {
          const nRes = await fetch("/api/notifications", { cache: "no-store" });
          if (nRes.ok && active) {
            const nData = await nRes.json();
            setNotifications(nData.notifications ?? []);
            setUnreadCount(nData.unread_count ?? 0);
          }
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await fetch("/api/notifications", { method: "PATCH" });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        mode,
        loading,
        notifications,
        unreadCount,
        refreshSession,
        refreshNotifications,
        markAllNotificationsRead,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
