/* eslint-disable security/detect-non-literal-fs-filename --
 * What the browser said is only compared with the names in the folder; the path that is opened is
 * made of one of those names, never of what came in. */
/**
 * ق-577 — where a line of the built page was in the file it was written in. The maps stay on the
 * server (scripts/keep-source-maps.mjs): they are not served, and not sent to Sentry.
 */
import { readdir, readFile } from "node:fs/promises";
import { SourceMap } from "node:module";
import path from "node:path";

const MAPS = path.resolve("dist", "maps");

/** `at` is «name-hash.js:line:column», as its schema has checked. A line of an old build stays. */
export async function originalPlace(at: string) {
  const [file, line, column] = at.split(":") as [string, string, string];
  const built = { file, line: Number(line), column: Number(column) };
  const maps = await readdir(MAPS).catch((): string[] => []);
  const map = maps.find((name) => name === `${file}.map`);
  if (!map) return built;
  const kept = new SourceMap(JSON.parse(await readFile(path.join(MAPS, map), "utf8")));
  const found = kept.findEntry(built.line - 1, built.column - 1);
  if (!("originalSource" in found) || !found.originalSource) return built;
  return {
    file: found.originalSource.replace(/^(\.\.\/)+/, ""),
    line: found.originalLine + 1,
    column: found.originalColumn + 1,
  };
}
