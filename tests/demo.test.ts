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
