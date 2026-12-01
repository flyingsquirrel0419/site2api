import { mkdir, writeFile } from "node:fs/promises";
import { hostedAssets } from "../dist/hosted.js";

const output = new URL("../public-demo/", import.meta.url);
await mkdir(output, { recursive: true });
await Promise.all(Object.entries(hostedAssets).map(([name, asset]) =>
  writeFile(new URL(name, output), asset),
));
