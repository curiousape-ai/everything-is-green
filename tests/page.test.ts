import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

describe("source page", () => {
  const doc = parse(readFileSync(resolve(root, "index.html"), "utf8"));

  test("declares language, charset, viewport, title and the app mount", () => {
    expect(doc.documentElement.getAttribute("lang")).toBe("en");
    expect(doc.querySelector("meta[charset]")?.getAttribute("charset")?.toLowerCase()).toBe("utf-8");
    expect(doc.querySelector('meta[name="viewport"]')?.getAttribute("content")).toContain("width=device-width");
    expect(doc.querySelector("title")?.textContent).toBe("Everything Is Green");
    expect(doc.querySelector("#app")).not.toBeNull();
  });

  test("loads the game as a module and has no inline scripts", () => {
    const scripts = [...doc.querySelectorAll("script")];
    expect(scripts).toHaveLength(1);
    expect(scripts[0].getAttribute("type")).toBe("module");
    expect(scripts[0].getAttribute("src")).toBe("/src/main.ts");
    expect(scripts[0].textContent?.trim()).toBe("");
  });
});

describe("production build", () => {
  let html = "";
  let doc: Document;

  beforeAll(() => {
    execFileSync("npx", ["vite", "build"], { cwd: root, stdio: "pipe" });
    html = readFileSync(resolve(dist, "index.html"), "utf8");
    doc = parse(html);
  }, 120_000);

  test("keeps the title, language and mount point", () => {
    expect(doc.documentElement.getAttribute("lang")).toBe("en");
    expect(doc.querySelector("title")?.textContent).toBe("Everything Is Green");
    expect(doc.querySelector("#app")).not.toBeNull();
  });

  test("references hashed assets that exist, and no longer points at TypeScript sources", () => {
    const refs = [
      ...[...doc.querySelectorAll("script[src]")].map((el) => el.getAttribute("src")!),
      ...[...doc.querySelectorAll('link[rel="stylesheet"]')].map((el) => el.getAttribute("href")!),
    ];
    expect(refs.length).toBeGreaterThanOrEqual(2);
    for (const ref of refs) {
      expect(ref).toMatch(/^\/assets\/.+-[\w-]+\.(js|css)$/);
      expect(existsSync(resolve(dist, "." + ref)), ref).toBe(true);
    }
    expect(html).not.toContain("/src/");
    expect(html).not.toContain(".ts\"");
  });

  test("copies public files and ships the game logic", () => {
    expect(existsSync(resolve(dist, "favicon.svg"))).toBe(true);
    const js = readdirSync(resolve(dist, "assets"))
      .filter((f) => f.endsWith(".js"))
      .map((f) => readFileSync(resolve(dist, "assets", f), "utf8"))
      .join("\n");
    expect(js).toContain("The dependency is late");
    expect(js).toContain("Something actually improved");
  });

  test("has no inline event handlers or javascript: links", () => {
    for (const el of doc.querySelectorAll("*")) {
      for (const attr of el.getAttributeNames()) {
        expect(attr.startsWith("on"), `${el.tagName} ${attr}`).toBe(false);
        if (attr === "href" || attr === "src") {
          expect(el.getAttribute(attr)?.trim().toLowerCase().startsWith("javascript:")).toBe(false);
        }
      }
    }
  });
});
