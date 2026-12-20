/**
 * ق-334 — the two DNS facts a connection needs, read from public DNS:
 *   · TXT  _codiq-challenge.<hostname>  holds the store's token  → he controls the name;
 *   · CNAME <hostname> → the platform's target                   → its visitors reach us.
 * Cloudflare for SaaS supports a CNAME only (an A record is «not a supported setup»), so an apex
 * name is answered with «use www.» rather than half-working.
 *
 * `lookups` is an object so the suites can answer for names that do not exist on the internet.
 */
import { promises as dns } from "node:dns";

export const lookups = {
  txt: (name: string) => dns.resolveTxt(name),
  cname: (name: string) => dns.resolveCname(name),
};

const challengeName = (hostname: string) => `_codiq-challenge.${hostname}`;

export async function readDns(hostname: string, token: string, target: string) {
  const txt = await lookups.txt(challengeName(hostname)).catch(() => [] as string[][]);
  const proved = txt.some((parts) => parts.join("") === token);
  const cnames = await lookups.cname(hostname).catch(() => [] as string[]);
  const pointed = cnames.some((name) => name.toLowerCase().replace(/\.$/, "") === target);
  return { proved, pointed };
}

export function dnsRecords(hostname: string, token: string, target: string) {
  return [
    { type: "TXT", name: challengeName(hostname), value: token },
    { type: "CNAME", name: hostname, value: target },
  ];
}
