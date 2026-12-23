/**
 * Phase 22 — `t(key)`: the screen's words from the catalog of the active language. One language
 * (Arabic) is filled today; the shape is what a second one plugs into (P27-9). `{name}` in a
 * message is replaced from `params`.
 *
 * G-10 — only the words every page needs are here. Each surface brings its own with its code: the
 * page's first import is its `for-*.ts`, which hands them to `addWords`. `pnpm words:guard` walks
 * the imports and refuses a word its page does not bring, and one asked for while a module loads.
 */
import type { MessageKey } from "./ar";
import { arCommon } from "./ar-common";
import { arCrash } from "./ar-crash";
import { arHomePayments } from "./ar-home-payments";
import { arLoading } from "./ar-loading";
import { arMarketingNav } from "./ar-marketing-nav";
import { arNav } from "./ar-nav";
import { arNet } from "./ar-net";
import { arNotFound } from "./ar-not-found";
import { arOwnerNav } from "./ar-owner-nav";
import { arSettingsNav } from "./ar-settings-nav";
import { arTitles } from "./ar-titles";

const words: Record<string, string> = {
  ...arCommon,
  ...arCrash,
  ...arHomePayments,
  ...arLoading,
  ...arMarketingNav,
  ...arNav,
  ...arNet,
  ...arNotFound,
  ...arOwnerNav,
  ...arSettingsNav,
  ...arTitles,
};

/** Called once by each surface's `for-*.ts`, before any screen of it is drawn. */
export function addWords(...tables: Array<Partial<Record<MessageKey, string>>>): void {
  Object.assign(words, ...tables);
}

/** Whether there are words for a code the server sent (a new one may have none yet). */
export const hasWords = (key: string): key is MessageKey => key in words;

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const message = words[key] ?? key;
  if (!params) return message;
  return message.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole
  );
}
