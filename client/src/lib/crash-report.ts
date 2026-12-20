/**
 * ق-355 — a crash in a visitor's browser reaches our server's log, so we hear of it before a
 * merchant writes in. It carries the kind of page, which boundary caught it and the error's
 * type name: never the message or the path, which can carry a name, an order or a token.
 */
import { surfaceOf } from "./web-vitals";

const ENDPOINT = "/api/public/client-errors";
const TYPE_NAME = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

export function reportCrash(error: unknown, boundary: "page" | "app") {
  try {
    const surface = surfaceOf(window.location.pathname);
    if (!surface || typeof navigator.sendBeacon !== "function") return;
    const kind = error instanceof Error && TYPE_NAME.test(error.name) ? error.name : "Error";
    const body = JSON.stringify({ surface, boundary, kind });
    navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
  } catch {
    // Reporting must never be the second crash.
  }
}
