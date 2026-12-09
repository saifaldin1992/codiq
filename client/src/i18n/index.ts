/**
 * Phase 22 — `t(key)`: the screen's words from the catalog of the active language. One language
 * (Arabic) is filled today; the shape is what a second one plugs into (P27-9). `{name}` in a
 * message is replaced from `params`.
 */
import { ar, type MessageKey } from "./ar";

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const message: string = ar[key];
  if (!params) return message;
  return message.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole
  );
}
