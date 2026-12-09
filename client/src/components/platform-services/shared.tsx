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

export { dashboardApi as api } from "@/lib/dashboard-api";

export const SERVICE_STATE_LABELS: Record<ServiceState, string> = {
  available: "متاحة",
  coming_soon: "قريباً",
  disabled: "معطّلة",
  deprecated: "ستُوقف",
  retired: "أُوقفت",
};

export const stateTone = (state: string) =>
  state === "available" || state === "AVAILABLE"
    ? "bg-codiq-success-soft text-codiq-success"
    : state === "coming_soon" || state === "COMING_SOON"
      ? "bg-codiq-accent-soft text-codiq-accent-on-soft"
      : "bg-codiq-warning-soft text-codiq-warning";

export const input =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm text-codiq-text outline-none focus:border-codiq-accent";

export const label = "mb-1 block text-xs font-bold text-codiq-text-muted";
