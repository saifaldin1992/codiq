/**
 * ق-419 — whose address a request came in on. The platform's own (CODIQ_PUBLIC_BASE_URL and its
 * reserved labels, a loopback address, the Worker's workers.dev name) opens everything. A store's —
 * its connected domain, or its label under the platform's name — opens that store alone.
 */
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import { isReservedStoreSlug } from "./reserved-slugs.js";

/** "platform", the slug of the one store this address opens, or null: it opens none. */
type Address = "platform" | { slug: string } | null;

const KEEP_MS = 30_000;
const KEEP_AT_MOST = 1000;
const known = new Map<string, { address: Address; at: number }>();

function platformName(): string | null {
  try {
    return new URL(process.env.CODIQ_PUBLIC_BASE_URL ?? "").hostname.toLowerCase();
  } catch {
    return null;
  }
}

const isLoopback = (host: string) =>
  host === "localhost" || host === "[::1]" || /^127\.\d+\.\d+\.\d+$/.test(host);

async function look(host: string, platform: string | null): Promise<Address> {
  const ours = platform !== null && host.endsWith(`.${platform}`);
  const label = ours ? host.slice(0, -platform.length - 1) : null;
  if (label && isReservedStoreSlug(label)) return "platform";
  const store = await prisma.store.findFirst({
    where: label
      ? { OR: [{ customDomain: host }, { defaultSubdomain: label }] }
      : { customDomain: host },
    select: { slug: true },
  });
  // With no address configured (a developer's machine) an unknown name can only be the platform's.
  return store ?? (platform ? null : "platform");
}

const nameIn = (hostHeader: string) =>
  hostHeader.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

export async function addressOf(hostHeader: string | undefined): Promise<Address> {
  const host = nameIn(hostHeader ?? "");
  const platform = platformName();
  if (!host || host === platform || isLoopback(host) || host.endsWith(".workers.dev"))
    return "platform";
  const seen = known.get(host);
  if (seen && Date.now() - seen.at < KEEP_MS) return seen.address;
  const address = await look(host, platform);
  if (known.size >= KEEP_AT_MOST) known.clear();
  known.set(host, { address, at: Date.now() });
  return address;
}

/** Forgets what an address was: called when a domain goes live or leaves its store. */
export function forgetAddress(host: string) {
  known.delete(host);
}

/** ق-462: the store a name opens, for a page that asks — by the same rule, and while it is open. */
export async function storeForHost(rawHost: unknown) {
  if (typeof rawHost !== "string" || !rawHost.trim())
    throw new HttpError(400, "INVALID_HOST", "host مطلوب.");
  const address = await addressOf(rawHost);
  const store =
    address && address !== "platform"
      ? await prisma.store.findFirst({
          where: { slug: address.slug, isActive: true },
          select: { slug: true, name: true, customDomain: true },
        })
      : null;
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "لا يوجد متجر مرتبط بهذا الدومين.");
  const { slug, name, customDomain } = store;
  const matchedBy = customDomain === nameIn(rawHost) ? "custom_domain" : "default_subdomain";
  return { slug, name, matchedBy } as const;
}
