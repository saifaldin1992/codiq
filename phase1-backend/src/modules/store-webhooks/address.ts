/**
 * ق-331 — the platform POSTs to an address a merchant typed, so the address is checked twice:
 * when it is saved (https, no credentials, a name not a number) and again at the moment of
 * connecting, against the IP the name resolves to THEN. Checking only at save time would let a
 * name that pointed outside on Monday point at 169.254.169.254 on Tuesday (DNS rebinding); the
 * connection uses the very address that was checked, so there is no gap between the two.
 */
import { BlockList, isIP } from "node:net";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";

const INTERNAL = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const)
  INTERNAL.addSubnet(net, bits, "ipv4");
// IPv4-mapped addresses (::ffff:a.b.c.d) are judged by the IPv4 rules above — BlockList does
// that itself. The prefixes below EMBED an IPv4 address another way, and reach it through a
// translator: IPv4-compatible (::/96, which also holds :: and ::1), NAT64 and 6to4.
for (const [net, bits] of [
  ["::", 96],
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  INTERNAL.addSubnet(net, bits, "ipv6");

/** An IPv4 address written as IPv6 (::ffff:10.0.0.1) is judged as the IPv4 it is. */
export function isInternalAddress(address: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return INTERNAL.check(mapped[1], "ipv4");
  const family = isIP(address);
  if (family === 0) return true;
  return INTERNAL.check(address, family === 4 ? "ipv4" : "ipv6");
}

/** The suites' own receiver (host:port) — honoured outside production only. */
export function webhookTestHost(environment: NodeJS.ProcessEnv = process.env) {
  if (environment.NODE_ENV === "production") return null;
  return environment.CODIQ_WEBHOOK_TEST_HOST?.trim() || null;
}

/** null when the address may be saved; otherwise the reason, for the merchant. */
export function webhookUrlProblem(raw: string, environment = process.env): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "العنوان غير صالح.";
  }
  if (url.protocol !== "https:") return "العنوان يجب أن يبدأ بـ https://";
  if (url.username || url.password) return "لا تضع اسم مستخدم أو كلمة مرور داخل العنوان.";
  if (url.host === webhookTestHost(environment)) return null;
  if (isIP(url.hostname.replace(/^\[|\]$/g, "")) !== 0) return "استعمل اسم دومين لا رقم IP.";
  if (!url.hostname.includes(".") || /\.(local|internal|localhost)$/i.test(url.hostname))
    return "هذا العنوان داخليّ ولا يُرسَل إليه.";
  return null;
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number
) => void;

/** For https.request: resolves as usual, then refuses any internal address it resolved to. */
export function guardedLookup(allowHost: string | null) {
  return (hostname: string, options: object, callback: LookupCallback) => {
    dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error, []);
      const list = addresses as LookupAddress[];
      const internal = list.find((entry) => isInternalAddress(entry.address));
      if (internal && hostname !== allowHost) {
        const refused = Object.assign(new Error(`internal address ${internal.address}`), {
          code: "WEBHOOK_INTERNAL_ADDRESS",
        });
        return callback(refused, []);
      }
      const all = (options as { all?: boolean }).all;
      if (all) return callback(null, list);
      return callback(null, list[0].address, list[0].family);
    });
  };
}
