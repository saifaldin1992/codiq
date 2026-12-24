/**
 * ق-334 — which names a merchant may connect. Lowercase letters, digits and hyphens, at least
 * two labels, nothing numeric, and nothing that is the platform's own: its public address, the
 * CNAME target, or a name under either (a merchant claiming «evil.codiq.app» would be the
 * platform speaking for him).
 */
const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

function platformHosts(environment: NodeJS.ProcessEnv) {
  const hosts: string[] = [];
  const base = environment.CODIQ_PUBLIC_BASE_URL?.trim();
  if (base) {
    try {
      hosts.push(new URL(base).hostname.toLowerCase());
    } catch {
      // an unreadable base URL protects nothing; the target below still does
    }
  }
  const target = domainTarget(environment);
  if (target) hosts.push(target);
  return hosts;
}

/** The name every connected domain CNAMEs to (the Cloudflare for SaaS fallback). */
export function domainTarget(environment: NodeJS.ProcessEnv = process.env) {
  return environment.CODIQ_CUSTOM_DOMAIN_TARGET?.trim().toLowerCase().replace(/\.$/, "") || null;
}

/** The cleaned name, or the reason it cannot be connected. */
export function cleanHostname(
  raw: string,
  environment: NodeJS.ProcessEnv = process.env
): { hostname: string } | { problem: string } {
  const [host] = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/", 1);
  const hostname = host.replace(/\.$/, "");
  const labels = hostname.split(".");
  if (hostname.length > 253 || labels.length < 2 || !labels.every((label) => LABEL.test(label)))
    return { problem: "اكتب اسم الدومين فقط، مثل shop.example.com" };
  if (/^[0-9]+$/.test(labels[labels.length - 1])) return { problem: "اكتب اسم دومين، لا رقم IP." };
  const own = platformHosts(environment).find(
    (host) => hostname === host || hostname.endsWith(`.${host}`)
  );
  if (own) return { problem: "هذا الدومين تابع للمنصّة نفسها." };
  return { hostname };
}
