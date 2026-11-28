/**
 * Platform services and availability — shared. Split verbatim from PlatformServicesPanel.tsx
 * (review batch 7, ت-٣);
 * PlatformServicesPanel.tsx re-exports what it always exported.
 */

export type ServiceState = "available" | "coming_soon" | "disabled" | "deprecated" | "retired";

type Capability = { code: string; name: string; description: string; state: ServiceState };

export type Service = {
  code: string;
  name: string;
  description: string;
  state: ServiceState;
  dependencies: { kind: string; target: string; note: string }[];
  capabilities: Capability[];
};

export type Override = {
  id: string;
  scope: "platform" | "merchant" | "store";
  state: string;
  reason: string;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  revokedAt: string | null;
  merchant: { email: string; businessName: string } | null;
  store: { slug: string; name: string } | null;
  subject: { kind: "service" | "capability"; code: string; name: string };
};

type FlagRule = {
  id: string;
  scope: string;
  enabled: boolean;
  percentage: number | null;
  plan: { code: string; name: string } | null;
  merchant: { email: string } | null;
  store: { slug: string } | null;
};

export type FeatureFlag = {
  code: string;
  description: string;
  enabledDefault: boolean;
  rules: FlagRule[];
};

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
  return body as T;
}

export const SERVICE_STATE_LABELS: Record<ServiceState, string> = {
  available: "متاحة",
  coming_soon: "قريباً",
  disabled: "معطّلة",
  deprecated: "ستُوقف",
  retired: "أُوقفت",
};

export const stateTone = (state: string) =>
  state === "available" || state === "AVAILABLE"
    ? "bg-[var(--codiq-success-soft)] text-[var(--codiq-success)]"
    : state === "coming_soon" || state === "COMING_SOON"
      ? "bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent-on-soft)]"
      : "bg-[var(--codiq-warning-soft)] text-[var(--codiq-warning)]";

export const input =
  "w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]";

export const label = "mb-1 block text-xs font-bold text-[var(--codiq-text-muted)]";
