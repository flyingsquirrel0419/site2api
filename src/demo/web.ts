import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { css, html, js } from "./page.js";

export async function serveDemo(search: (query: string) => Promise<string>): Promise<void> {
  let base = "";
  let inFlight = 0;
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    if (req.headers.host !== new URL(base).host || req.headers["sec-fetch-site"] === "cross-site" && req.url !== "/") {
      res.writeHead(403).end();
      return;
    }
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET" }).end();
      return;
    }
    if (!req.url?.startsWith("/") || req.url.length > 1024) {
      res.writeHead(400).end();
      return;
    }
    const url = new URL("http://localhost" + req.url);
    const asset = url.pathname === "/" ? [html, "text/html"] : url.pathname === "/demo.css" ? [css, "text/css"] :
      url.pathname === "/demo.js" ? [js, "text/javascript"] : null;
    if (asset) {
      res.writeHead(200, { "Content-Type": asset[1] + "; charset=utf-8" }).end(asset[0]);
      return;
    }
    if (url.pathname !== "/search") {
      res.writeHead(404).end();
      return;
    }
    const send = (status: number, body: object) => res
      .writeHead(status, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(body));
    const query = url.searchParams.get("q")?.trim() ?? "";
    if (!query || query.length > 80) {
      send(400, { error: "Enter a search between 1 and 80 characters." });
      return;
    }
    if (inFlight >= 4) {
      send(429, { error: "The demo is busy. Try again in a moment." });
      return;
    }
    inFlight++;
    try {
      const output = await search(query);
      send(200, { status: "HTTP 200", ...JSON.parse(output.slice("HTTP 200\n".length)) });
    } catch {
      send(502, { error: "The demo MCP server did not return a result. Try again." });
    } finally {
      inFlight--;
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const stop = () => {
    server.close();
    server.closeAllConnections();
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    console.log(`Web demo: ${base}/ (Ctrl+C to stop)`);
    await once(server, "close");
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
    stop();
  }
}
