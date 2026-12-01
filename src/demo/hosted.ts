// Public demo: no destination, credentials, tool name, or executable supplied by visitors.
import { fileURLToPath } from "node:url";
import { css, html, scriptFor } from "./page.js";
import { withDemo } from "./run.js";

export const hostedAssets = {
  "index.html": html.replace(
    "Synthetic catalog · No login · No model API key",
    'Synthetic catalog · No login · No model API key · <a href="https://github.com/flyingsquirrel0419/site2api">Source on GitHub</a>',
  ),
  "demo.css": css + "\nfooter a{color:var(--mint)}\n",
  "demo.js": scriptFor("/api/search"),
};

export default async function searchDemo(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return Response.json({ error: "Use GET." }, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  if (request.url.length > 1024) {
    return Response.json({ error: "Search is too long." }, { status: 400, headers });
  }
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!q || q.length > 80) {
    return Response.json({ error: "Enter a search between 1 and 80 characters." }, { status: 400, headers });
  }
  try {
    const result = await withDemo(
      fileURLToPath(new URL("./runtime/server.mjs", import.meta.url)),
      () => undefined,
      async (search) => {
        const output = await search(q);
        return { status: "HTTP 200", ...JSON.parse(output.slice("HTTP 200\n".length)) };
      },
    );
    return Response.json(result, { headers });
  } catch (error) {
    console.error("Demo MCP failed:", error);
    return Response.json({ error: "The demo MCP server did not return a result. Try again." }, { status: 502, headers });
  }
}
