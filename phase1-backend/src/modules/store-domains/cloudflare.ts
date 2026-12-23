/**
 * ق-334 — Cloudflare for SaaS «custom hostnames»: one per connected domain, created once the
 * merchant's CNAME is in place, so validation runs over HTTP (Cloudflare's recommendation when
 * the CNAME exists) and the certificate follows by itself. Ready means BOTH status and
 * ssl.status are «active» (developers.cloudflare.com, Cloudflare for SaaS: getting started).
 *
 * The zone and an API token limited to «SSL and Certificates: Edit» on it are the platform
 * owner's (CODIQ_CF_SAAS_ZONE_ID, CODIQ_CF_SAAS_API_TOKEN). The API address can be pointed at
 * the suites' fake outside production only.
 */
const API = "https://api.cloudflare.com/client/v4";

export function saasConfig(environment: NodeJS.ProcessEnv = process.env) {
  const zone = environment.CODIQ_CF_SAAS_ZONE_ID?.trim();
  const token = environment.CODIQ_CF_SAAS_API_TOKEN?.trim();
  if (!zone || !token) return null;
  const testBase =
    environment.NODE_ENV === "production" ? null : environment.CODIQ_CF_API_BASE?.trim();
  return { zone, token, base: testBase || API };
}

type Hostname = { id: string; hostname?: string; status: string; ssl?: { status?: string } };

async function call<T = Hostname>(path: string, init: RequestInit = {}): Promise<T | null> {
  const config = saasConfig();
  if (!config) throw new Error("Cloudflare for SaaS is not configured");
  const response = await fetch(`${config.base}/zones/${config.zone}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json().catch(() => null)) as {
    success?: boolean;
    result?: T | null;
    errors?: { message?: string }[];
  } | null;
  if (!response.ok || !body?.success) {
    const why = body?.errors?.map((error) => error.message).join("; ") || `HTTP ${response.status}`;
    throw Object.assign(new Error(`Cloudflare: ${why}`), { status: response.status });
  }
  return body.result ?? null;
}

/** The zone's hostname for a name: a new one, or the one made by a call whose answer was lost. */
export async function ensureHostname(hostname: string) {
  try {
    return await call("/custom_hostnames", {
      method: "POST",
      body: JSON.stringify({ hostname, ssl: { method: "http", type: "dv" } }),
    });
  } catch (error) {
    if ((error as { status?: number }).status !== 409) throw error;
    const query = `?hostname=${encodeURIComponent(hostname)}`;
    const there = await call<Hostname[]>(`/custom_hostnames${query}`);
    const same = there?.find((one) => one.hostname === hostname);
    if (!same) throw error;
    return same;
  }
}

export const readHostname = (id: string) => call(`/custom_hostnames/${encodeURIComponent(id)}`);

/** Deletes it; one Cloudflare no longer has (404) is already deleted. Any other failure throws. */
export async function deleteHostname(id: string) {
  try {
    await call(`/custom_hostnames/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch (error) {
    if ((error as { status?: number }).status !== 404) throw error;
  }
}

export const isLive = (hostname: Hostname | null) =>
  hostname?.status === "active" && hostname.ssl?.status === "active";
