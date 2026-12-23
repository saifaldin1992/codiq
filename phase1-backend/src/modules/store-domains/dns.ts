/**
 * ق-334 — the two DNS facts a connection needs, read from public DNS:
 *   · TXT  _codiq-challenge.<hostname>  holds the store's token  → he controls the name;
 *   · CNAME <hostname> → the platform's target                   → its visitors reach us.
 * Cloudflare for SaaS supports a CNAME only (an A record is «not a supported setup»), so an apex
 * name is answered with «use www.» rather than half-working.
 *
 * A record is «missing» only when DNS SAID so; a resolver that did not answer is «unknown», and
 * nothing is decided on it (ق-419).
 *
 * `lookups` is an object so the suites can answer for names that do not exist on the internet.
 */
import { promises as dns } from "node:dns";

export const lookups = {
  txt: (name: string) => dns.resolveTxt(name),
  cname: (name: string) => dns.resolveCname(name),
};

type RecordState = "found" | "missing" | "unknown";
const NO_SUCH_RECORD = new Set(["ENOTFOUND", "ENODATA"]);

const challengeName = (hostname: string) => `_codiq-challenge.${hostname}`;

async function look<T>(asked: Promise<T[]>, wanted: (value: T) => boolean): Promise<RecordState> {
  try {
    return (await asked).some(wanted) ? "found" : "missing";
  } catch (error) {
    return NO_SUCH_RECORD.has((error as { code?: string }).code ?? "") ? "missing" : "unknown";
  }
}

export const readProof = (hostname: string, token: string) =>
  look(lookups.txt(challengeName(hostname)), (parts) => parts.join("") === token);

export const readPointer = (hostname: string, target: string) =>
  look(lookups.cname(hostname), (name) => name.toLowerCase().replace(/\.$/, "") === target);

export function dnsRecords(hostname: string, token: string, target: string) {
  return [
    { type: "TXT", name: challengeName(hostname), value: token },
    { type: "CNAME", name: hostname, value: target },
  ];
}
