"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { useAuthStore } from "@/store/authStore";

const THEME_STORAGE_PREFIX = "peek-theme";

export function ThemeSync() {
  const { theme, setTheme } = useTheme();
  const user = useAuthStore((state) => state.user);

  // 📥 Initial Sync: Load user-specific theme preference on identity change
  // We exclude 'theme' from dependencies to prevent infinite loop during synchronization
  // 📥 Initial Sync: Load user-specific theme preference on identity change
  useEffect(() => {
    if (typeof window === "undefined") return;

    const storageKey = `${THEME_STORAGE_PREFIX}:${user?.uuid ?? "guest"}`;
    const savedTheme = window.localStorage.getItem(storageKey);

    if (savedTheme && savedTheme !== theme) {
      setTheme(savedTheme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uuid]); // ← drop setTheme; intentionally omitted (stable enough, guarded by comparison above)

  // 📤 Persistence: Save theme changes to user-specific storage
  useEffect(() => {
    if (typeof window === "undefined" || !theme) return;

    const storageKey = `${THEME_STORAGE_PREFIX}:${user?.uuid ?? "guest"}`;
    window.localStorage.setItem(storageKey, theme);
  }, [theme, user?.uuid]);

  return null;
}
