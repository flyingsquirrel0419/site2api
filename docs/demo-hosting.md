# Hosting the browser demo

The Vercel configuration deploys only the demo UI and `/api/search`. It needs no
accounts for visitors, API keys, database, domain purchase, or environment variables.

Each search starts the built-in synthetic shop on loopback, verifies its fixed
read operation, generates a stdio MCP server, and calls `search_products` through
that server. The response displayed in the browser is from that call. The
visualization doesn't run the browser recorder or access a user's real website.
Only the search term is accepted; visitors cannot set the target, credentials,
tool name, or executable. Searches do not write catalog data.

For local development, use `pnpm build` then `node dist/cli.js demo --web`. To
build the public assets, run `pnpm build` then
`node scripts/build-hosted-demo.mjs`. The generated `public-demo/` directory
doesn't contain the API; `api/search.js` is the Vercel Function entry point.
