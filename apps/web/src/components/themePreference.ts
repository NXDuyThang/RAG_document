export const THEME_STORAGE_KEY = "document.theme";
export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export function parseThemePreference(value: unknown): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  return preference === "system" ? (systemDark ? "dark" : "light") : preference;
}

export function readThemePreference(storage: Pick<Storage, "getItem">): ThemePreference {
  try { return parseThemePreference(storage.getItem(THEME_STORAGE_KEY)); }
  catch { return "system"; }
}

export function storeThemePreference(storage: Pick<Storage, "setItem" | "removeItem">, preference: ThemePreference): void {
  try {
    if (preference === "system") storage.removeItem(THEME_STORAGE_KEY);
    else storage.setItem(THEME_STORAGE_KEY, preference);
  } catch { /* The current page still works when browser storage is blocked. */ }
}

// Runs in <head> before the page paints; no user data is interpolated.
export const THEME_BOOTSTRAP_SCRIPT = `(function(){var p='system';try{var v=localStorage.getItem('${THEME_STORAGE_KEY}');if(v==='light'||v==='dark')p=v;}catch(e){}var dark=false;try{dark=window.matchMedia('(prefers-color-scheme: dark)').matches;}catch(e){}var t=p==='system'?(dark?'dark':'light'):p;document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;})();`;
