"use client";

import { useEffect, useState } from "react";
import { parseThemePreference, readThemePreference, resolveTheme, storeThemePreference, THEME_STORAGE_KEY, type ThemePreference, type ResolvedTheme } from "./themePreference";

const THEME_EVENT = "document-theme-change";

export default function ThemeControl() {
  const [theme, setTheme] = useState<ResolvedTheme>("light");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    let current: ThemePreference = "system";
    try { current = readThemePreference(window.localStorage); } catch { /* Storage may be unavailable. */ }
    function apply(next: ThemePreference) {
      current = next;
      const theme = resolveTheme(next, media.matches);
      setTheme(theme);
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    }
    const onSystemChange = () => apply(current);
    const onLocalChange = (event: Event) => apply(parseThemePreference((event as CustomEvent).detail));
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) apply(parseThemePreference(event.newValue));
    };
    apply(current);
    setReady(true);
    media.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    window.addEventListener(THEME_EVENT, onLocalChange);
    return () => {
      media.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(THEME_EVENT, onLocalChange);
    };
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    try { storeThemePreference(window.localStorage, next); } catch { /* Apply without persistence. */ }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
  }

  return <button type="button" className="theme-control" onClick={toggle} disabled={!ready} aria-label="Chế độ tối" aria-pressed={theme === "dark"} title={theme === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}>
    <svg className="theme-icon-moon" aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20.9 13a9 9 0 0 1-9.9-9.9A9 9 0 1 0 20.9 13Z" /></svg>
    <svg className="theme-icon-sun" aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
  </button>;
}
