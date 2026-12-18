import { baghdadToday } from "@/lib/baghdad-time";

/**
 * ق-312 — what a footer says about the platform itself.
 *
 * The version is package.json's, written into the bundle at build time (vite.config.ts
 * `define`); tools/bump-version.mjs raises it with every update by its kind — a feature
 * raises the middle number, a fix the last — so no one types it and no footer lags behind
 * the code it is part of. The year is this year in Baghdad, read when the page renders, so
 * it turns over by itself at midnight on 1 January there.
 */
declare const __CODIQ_VERSION__: string | undefined;

const built = typeof __CODIQ_VERSION__ === "string" ? __CODIQ_VERSION__ : "0.0.0";
export const APP_VERSION = `v${built}`;

export function copyrightYear(): string {
  return baghdadToday().slice(0, 4);
}
