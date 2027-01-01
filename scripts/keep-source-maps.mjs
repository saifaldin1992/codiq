/**
 * ق-577 — the page's source maps leave the folder that is served. The server reads them to say
 * which line of which file a crash was at (web-vitals/original-place.ts); a visitor cannot, and
 * nothing is uploaded. The code itself is dropped from them: names and positions are enough.
 *
 * Runs in `pnpm build`, right after Vite.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const served = path.join(dist, "public");
const kept = path.join(dist, "maps");

rmSync(kept, { recursive: true, force: true });
mkdirSync(kept, { recursive: true });
const maps = readdirSync(served, { recursive: true }).filter((name) => name.endsWith(".map"));
for (const name of maps) {
  const { sourcesContent: _code, ...map } = JSON.parse(
    readFileSync(path.join(served, name), "utf8")
  );
  writeFileSync(path.join(kept, path.basename(name)), JSON.stringify(map));
  rmSync(path.join(served, name));
}
console.log(`source maps: ${maps.length} kept beside the server`);
