import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, loadTheme, nextTheme, saveTheme } from "../src/config/theme.ts";

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
  };
};

describe("theme preference", () => {
  it("defaults to dark", () => {
    expect(DEFAULT_THEME).toBe("dark");
    expect(loadTheme(memoryStorage())).toBe("dark");
  });

  it("toggles between dark and light", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
  });

  it("round-trips through storage", () => {
    const storage = memoryStorage();
    saveTheme("light", storage);
    expect(loadTheme(storage)).toBe("light");
  });

  it("ignores invalid stored values", () => {
    expect(loadTheme(memoryStorage({ "nodalwire.theme": "neon" }))).toBe("dark");
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(loadTheme(broken)).toBe("dark");
    expect(() => saveTheme("light", broken)).not.toThrow();
  });
});
