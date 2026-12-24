import { readFileSync } from "node:fs";

/** A ratchet's recorded numbers, or null before its first `--write`. */
export function readBaseline(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
