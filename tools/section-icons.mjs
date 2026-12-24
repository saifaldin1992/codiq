/**
 * ق-485: writes `client/src/assets/section-icons.svg`, the filled Phosphor pictures of the names
 * listed in `components/ui/section-icon.tsx`. `pnpm night:test` compares.
 * Run: pnpm section:icons
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const LIST = path.join(root, "client/src/components/ui/section-icon.tsx");
const OUT = path.join(root, "client/src/assets/section-icons.svg");
const FILLED = path.join(root, "node_modules/@phosphor-icons/core/assets/fill");

function namesIn(source) {
  return [...source.matchAll(/^ {2}\| "([a-z-]+)"/gm)].map((match) => match[1]);
}

function sprite(names) {
  const symbols = names.map((name) => {
    const svg = readFileSync(path.join(FILLED, `${name}-fill.svg`), "utf8");
    const inside = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(svg)[1];
    return `<symbol id="${name}" viewBox="0 0 256 256">${inside}</symbol>`;
  });
  const note = "<!-- Phosphor Icons, MIT licence: https://phosphoricons.com -->";
  return `<svg xmlns="http://www.w3.org/2000/svg">\n${note}\n${symbols.join("\n")}\n</svg>\n`;
}

/** The names, what the file should hold, and what it holds. */
export function current() {
  const names = namesIn(readFileSync(LIST, "utf8"));
  return { names, wanted: sprite(names), found: readFileSync(OUT, "utf8") };
}

if (process.argv[1] === import.meta.filename) {
  const names = namesIn(readFileSync(LIST, "utf8"));
  writeFileSync(OUT, sprite(names));
  console.log(`section-icons: ${names.length} icons written`);
}
