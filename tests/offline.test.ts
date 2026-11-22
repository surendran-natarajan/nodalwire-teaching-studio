// @vitest-environment node
// Offline guarantees: the app has no remote dependencies, and the webview's
// Content Security Policy would block any network request anyway.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) return sourceFiles(abs);
    return /\.(ts|tsx|css|html)$/.test(name) ? [abs] : [];
  });
}

const ALLOWED_URL = /^https?:\/\/(www\.w3\.org\/|ipc\.localhost|nwlesson\.localhost|localhost:1420)/;

describe("offline operation", () => {
  it("app code references no remote URLs", () => {
    const offenders: string[] = [];
    for (const file of [...sourceFiles(join(ROOT, "src")), join(ROOT, "index.html")]) {
      for (const match of readFileSync(file, "utf8").matchAll(/https?:\/\/[^\s"'`)]+/g)) {
        if (!ALLOWED_URL.test(match[0])) offenders.push(`${file}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("only the asset reader uses fetch, and nothing opens sockets", () => {
    const uses: string[] = [];
    for (const file of sourceFiles(join(ROOT, "src"))) {
      const text = readFileSync(file, "utf8");
      if (/\bfetch\(/.test(text)) uses.push(file.slice(ROOT.length + 1));
      expect(text, file).not.toMatch(/XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
    }
    expect(uses).toEqual(["src/shell/lessonHost.ts"]);
  });

  it("the Content Security Policy allows no network origins", () => {
    const conf = JSON.parse(readFileSync(join(ROOT, "src-tauri/tauri.conf.json"), "utf8"));
    const csp: string = conf.app.security.csp;
    const allowed = new Set([
      "'self'",
      "'unsafe-inline'",
      "data:",
      "blob:",
      "nwlesson:",
      "http://nwlesson.localhost",
      "ipc:",
      "http://ipc.localhost",
    ]);
    const directives = csp.split(";").map((d) => d.trim()).filter(Boolean);
    expect(directives.map((d) => d.split(/\s+/)[0])).toContain("default-src");
    for (const directive of directives) {
      const [name, ...sources] = directive.split(/\s+/);
      for (const source of sources) expect(allowed.has(source), `${name} ${source}`).toBe(true);
    }
    expect(csp).toMatch(/script-src 'self'(;|$)/);
  });

  it("has no runtime dependencies beyond React and the Tauri API", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    expect(Object.keys(pkg.dependencies).sort()).toEqual(["@tauri-apps/api", "react", "react-dom"]);
  });
});
