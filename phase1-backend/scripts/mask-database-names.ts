/**
 * ق-571 — the workflows' log is public, and a tool that cannot reach a database says its host
 * aloud. GitHub hides a secret where it is printed whole, not the host inside it: so every job
 * that holds a database address runs this first, and hides its hosts, the project's name in them
 * and its password. It prints nothing but masks, and nothing at all outside GitHub.
 */
import { directHost, isNeonHost } from "../src/db/database-url.js";

function namesIn(address: string): string[] {
  const { hostname, password } = new URL(address);
  const direct = directHost(hostname);
  const [project, ...zone] = direct.split(".");
  const neon = isNeonHost(hostname)
    ? [direct, `${project}-pooler.${zone.join(".")}`, `${project}-pooler`, project]
    : [];
  // GitHub refuses a mask shorter than four letters in practice: it would hide every «db» there is.
  return [hostname, ...neon, password, decodeURIComponent(password)].filter(
    (name) => name.length > 3 && name !== "localhost"
  );
}

if (process.env.GITHUB_ACTIONS === "true") {
  const addresses = [process.env.CODIQ_DB_URL_DIRECT, process.env.CODIQ_DB_URL_POOLED];
  const names = addresses.flatMap((address) =>
    address && URL.canParse(address) ? namesIn(address) : []
  );
  for (const name of Array.from(new Set(names))) console.log(`::add-mask::${name}`);
}
