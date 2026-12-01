import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { generate } from "../generate/generate.js";
import type { Annotations } from "../infer/annotations.js";
import { analyzeHar } from "../pipeline.js";
import { verify } from "../verify/verify.js";
import { ANNOTATIONS_FILE, loadCatalog, SECRETS_FILE, VERIFY_FILE } from "../workspace.js";

const products = [
  { id: 1, name: "Mechanical Keyboard", price: 59 },
  { id: 2, name: "USB-C Hub", price: 29 },
  { id: 3, name: "Desk Lamp", price: 34 },
];
const sampleQueries = ["keyboard", "hub"];
const newQuery = "desk lamp";

type Search = (query: string) => Promise<string>;

export async function withDemo<T>(
  runtimePath: string,
  log: (line: string) => void,
  use: (search: Search) => Promise<T>,
): Promise<T> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (req.method !== "GET" || url.pathname !== "/api/products") {
      res.writeHead(404).end();
      return;
    }
    const query = (url.searchParams.get("q") ?? "").toLowerCase();
    const results = products.filter((product) => product.name.toLowerCase().includes(query));
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ results }));
  });
  const dir = await mkdtemp(join(tmpdir(), "site2api-demo-"));
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    log("1/4 Sample two real requests to the local demo shop (no browser or account).");
    const entries = await Promise.all(sampleQueries.map(async (q) => {
      const url = new URL("/api/products", base);
      url.searchParams.set("q", q);
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`Demo shop returned HTTP ${response.status}.`);
      return {
        request: { method: "GET", url: url.href, headers: [] },
        response: {
          status: response.status,
          headers: [{ name: "content-type", value: "application/json" }],
          content: { mimeType: "application/json", text: await response.text() },
        },
      };
    }));
    const analysis = analyzeHar(JSON.stringify({ log: { version: "1.2", entries } }), { source: "local demo samples" });
    await mkdir(join(dir, dirname(SECRETS_FILE)), { mode: 0o700 });
    await writeFile(join(dir, "openapi.yaml"), analysis.yaml);
    await writeFile(join(dir, SECRETS_FILE), JSON.stringify(analysis.secrets), { mode: 0o600 });
    const catalog = await loadCatalog(dir);
    const op = catalog.operations[0];
    if (catalog.operations.length !== 1 || !op || op.method !== "GET" || op.auth.cookies.length || op.auth.bearer || op.auth.apiKeys.length) {
      throw new Error("Expected one public read operation in the demo.");
    }
    const annotations: Annotations = {
      version: 1,
      operations: { [op.id]: { tool: "search_products", description: "Search the local demo shop catalog." } },
    };
    await writeFile(join(dir, ANNOTATIONS_FILE), JSON.stringify(annotations));

    log("2/4 Verify the generated read operation against the shop.");
    const report = await verify(catalog, annotations, { credentials: {}, rate: 0, recorded: analysis.operations });
    if (report.results.length !== 1 || report.results[0]?.status !== "pass") {
      throw new Error("Demo verification did not pass; no MCP tool was started.");
    }
    log("    PASS search_products (live response matches the sampled schema).");
    await writeFile(join(dir, VERIFY_FILE), JSON.stringify(report));
    const result = await generate(dir, { runtimePath, onlyVerified: true, allowWrites: false, name: "site2api demo shop" });
    if (result.tools.tools.length !== 1 || result.tools.tools[0]?.kind !== "read") {
      throw new Error("Expected exactly one read-only MCP tool.");
    }

    log("3/4 Start the generated MCP server as a separate Node.js process.");
    const client = new Client({ name: "site2api-demo", version: "1.0.0" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [join(result.outDir, "server.mjs")],
      env: { SITE2API_RATE: "0" },
    });
    try {
      await client.connect(transport, { timeout: 10000 });
      const { tools } = await client.listTools({}, { timeout: 10000 });
      if (tools.length !== 1 || tools[0]?.name !== "search_products") {
        throw new Error("The generated MCP server did not advertise search_products.");
      }
      return await use(async (query) => {
        const response = await client.callTool(
          { name: "search_products", arguments: { q: query } },
          undefined, { timeout: 10000 },
        );
        const content = Array.isArray(response.content) ? response.content : [];
        const output = content.map((entry) => entry.type === "text" ? entry.text : "").join("\n");
        if (response.isError || !output.startsWith("HTTP 200\n")) {
          throw new Error("The generated MCP tool did not return a successful search.");
        }
        return output;
      });
    } finally {
      await transport.close();
    }
  } finally {
    try {
      if (server.listening) await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

export async function runDemo(runtimePath: string, log: (line: string) => void = console.log): Promise<void> {
  await withDemo(runtimePath, log, async (search) => {
    log(`4/4 Call search_products with new input: "${newQuery}".`);
    const output = await search(newQuery);
    if (!output.includes("Desk Lamp")) throw new Error("The demo search did not return Desk Lamp.");
    log(output);
    log("\nSuccess: a verified MCP tool handled a new input without a browser, login, or model API key.");
    log("The sample site and generated server are temporary; both stop when the demo finishes.");
  });
}

export async function runWebDemo(runtimePath: string): Promise<void> {
  const { serveDemo } = await import("./web.js");
  await withDemo(runtimePath, console.log, serveDemo);
}
