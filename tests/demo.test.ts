import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";

const exec = promisify(execFile);
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

it("runs the no-login CLI demo through verification and a real MCP call", async () => {
  const { stdout } = await exec(process.execPath, [cli, "demo"], {
    env: {
      PATH: process.env.PATH,
      ANTHROPIC_API_KEY: "unused-demo-key",
      SITE2API_LLM_BASE_URL: "http://127.0.0.1:1",
      SITE2API_BASE_URL: "http://127.0.0.1:1",
      SITE2API_COOKIE: "unused-demo-cookie",
    },
    timeout: 15_000,
  });
  expect(stdout).toContain("Verify the generated read operation");
  expect(stdout).toContain('Call search_products with new input: "desk lamp"');
  expect(stdout).toContain("HTTP 200");
  expect(stdout).toContain('"name": "Desk Lamp"');
  expect(stdout).not.toContain("Mechanical Keyboard");
  expect(stdout).not.toContain("USB-C Hub");
  expect(stdout).not.toContain("unused-demo");
  expect(stdout).toContain("Success:");
}, 20_000);

it("lets the web preview submit new inputs to the generated server", async () => {
  const { spawn } = await import("node:child_process");
  const { once } = await import("node:events");
  const { createInterface } = await import("node:readline");
  const child = spawn(process.execPath, [cli, "demo", "--web"], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exit = once(child, "close");
  try {
    let base = "";
    for await (const line of createInterface({ input: child.stdout })) {
      const match = /^Web demo: (http:\/\/127\.0\.0\.1:\d+\/) /.exec(line);
      if (match) {
        base = match[1]!;
        break;
      }
    }
    expect(base).toMatch(/^http:/);
    const get = (path: string, options?: RequestInit) =>
      fetch(new URL(path, base), { ...options, signal: AbortSignal.timeout(5000) });
    const page = await get("/");
    expect(page.headers.get("content-security-policy")).toContain("script-src 'self'");
    expect(await page.text()).toContain("Call MCP tool");
    expect((await get("/demo.js")).status).toBe(200);
    expect((await get("/search?q=")).status).toBe(400);
    expect((await get("/search?q=lamp", { method: "POST" })).status).toBe(405);
    expect((await get("/search?q=lamp", { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
    const lamp = await get("/search?q=desk+lamp");
    expect(await lamp.json()).toEqual({ status: "HTTP 200", results: [{ id: 3, name: "Desk Lamp", price: 34 }] });
    const none = await get("/search?q=unlisted");
    expect(await none.json()).toEqual({ status: "HTTP 200", results: [] });
  } finally {
    child.kill("SIGTERM");
    expect(await exit).toEqual([0, null]);
  }
}, 20_000);

it("serves the hosted demo through a real generated MCP tool", async () => {
  const { stdout } = await exec(process.execPath, [
    "--input-type=module", "-e",
    `import search from "./api/search.js";
     for (const [q, method] of [["lamp", "GET"], ["key", "GET"], ["unlisted", "GET"], ["", "GET"], ["lamp", "POST"]]) {
       const res = await search.fetch(new Request("https://example.test/api/search?" + new URLSearchParams({ q }), { method }));
       console.log(JSON.stringify({ status: res.status, json: await res.json() }));
     }`,
  ], { timeout: 20_000 });
  expect(stdout.trim().split("\n").map((line) => JSON.parse(line))).toEqual([
    { status: 200, json: { status: "HTTP 200", results: [{ id: 3, name: "Desk Lamp", price: 34 }] } },
    { status: 200, json: { status: "HTTP 200", results: [{ id: 1, name: "Mechanical Keyboard", price: 59 }] } },
    { status: 200, json: { status: "HTTP 200", results: [] } },
    { status: 400, json: { error: "Enter a search between 1 and 80 characters." } },
    { status: 405, json: { error: "Use GET." } },
  ]);
}, 25_000);
