import { runInNewContext } from "node:vm";
import { parseThemePreference, readThemePreference, resolveTheme, storeThemePreference, THEME_BOOTSTRAP_SCRIPT, THEME_STORAGE_KEY } from "../../../web/src/components/themePreference";

describe("theme preference", () => {
  test.each(["light", "dark"] as const)("keeps explicit %s even when the system disagrees", preference => {
    expect(parseThemePreference(preference)).toBe(preference);
    expect(resolveTheme(preference, preference === "light")).toBe(preference);
  });
  test.each([null, undefined, "", "LIGHT", "<script>", {}, 1])("falls back to system for invalid value %p", value => {
    expect(parseThemePreference(value)).toBe("system");
  });
  test("system follows both OS modes", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
  test("persists and removes only the theme preference, including repeated requests", () => {
    const entries = new Map<string, string>([["access_token", "unrelated"]]);
    const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value); }, removeItem: (key: string) => { entries.delete(key); } };
    storeThemePreference(storage, "dark");
    storeThemePreference(storage, "dark");
    expect(readThemePreference(storage)).toBe("dark");
    storeThemePreference(storage, "light");
    expect(entries.get(THEME_STORAGE_KEY)).toBe("light");
    storeThemePreference(storage, "system");
    expect(readThemePreference(storage)).toBe("system");
    expect(entries.get("access_token")).toBe("unrelated");
  });
  test("handles missing preference and denied storage", () => {
    const denied = () => { throw new Error("Storage denied"); };
    expect(readThemePreference({ getItem: () => null })).toBe("system");
    expect(readThemePreference({ getItem: denied })).toBe("system");
    expect(() => storeThemePreference({ setItem: denied, removeItem: denied }, "light")).not.toThrow();
    expect(() => storeThemePreference({ setItem: denied, removeItem: denied }, "system")).not.toThrow();
  });
  test.each([
    ["light", true, "light"], ["dark", false, "dark"], [null, true, "dark"],
    [null, false, "light"], ["invalid", false, "light"],
  ])("initial paint matches persisted %p / OS dark %p", (saved, systemDark, expected) => {
    const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
    runInNewContext(THEME_BOOTSTRAP_SCRIPT, { localStorage: { getItem: () => saved }, window: { matchMedia: () => ({ matches: systemDark }) }, document: { documentElement: root } });
    expect(root.dataset.theme).toBe(expected);
    expect(root.style.colorScheme).toBe(expected);
  });
  test("initial paint survives blocked storage and unavailable matchMedia", () => {
    const root = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
    runInNewContext(THEME_BOOTSTRAP_SCRIPT, { window: {}, document: { documentElement: root } });
    expect(root.dataset.theme).toBe("light");
  });
});
