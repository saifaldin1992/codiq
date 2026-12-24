/**
 * Phase 22 — `t(key)`: the screen's words from the catalog of the active language. One language
 * (Arabic) is filled today; the shape is what a second one plugs into (P27-9). `{name}` in a
 * message is replaced from `params`.
 *
 * G-10 — only the words every page needs are here. Each surface brings its own with its code: the
 * page's first import is its `for-*.ts`, which hands them to `addWords`. `pnpm words:guard` walks
 * the imports and refuses a word its page does not bring, and one asked for while a module loads.
 */
import { num } from "@/lib/locale";
import type { MessageKey } from "./ar";
import { arCommon } from "./ar-common";
import { arCrash } from "./ar-crash";
import { arHomePayments } from "./ar-home-payments";
import { arLoading } from "./ar-loading";
import { arMerchantMenu } from "./ar-merchant-menu";
import { arNet } from "./ar-net";
import { arNotFound } from "./ar-not-found";
import { arOffer } from "./ar-offer";
import { arTitles } from "./ar-titles";

const words: Record<string, string> = {
  ...arCommon,
  ...arCrash,
  ...arHomePayments,
  ...arLoading,
  ...arMerchantMenu,
  ...arNet,
  ...arNotFound,
  ...arOffer,
  ...arTitles,
};

/** Called once by each surface's `for-*.ts`, before any screen of it is drawn. */
export function addWords(...tables: Array<Partial<Record<MessageKey, string>>>): void {
  Object.assign(words, ...tables);
}

/** Whether there are words for a code the server sent (a new one may have none yet). */
export const hasWords = (key: string): key is MessageKey => key in words;

/** ق-494: a number given as a number is written in the digits of the page's language. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const message = words[key] ?? key;
  if (!params) return message;
  return message.replace(/\{(\w+)\}/g, (whole, name: string) => {
    if (!(name in params)) return whole;
    const value = params[name];
    return typeof value === "number" ? num(value) : value;
  });
}
