/**
 * Platform maintenance and incidents — shared. Split verbatim from PlatformMaintenancePanel.tsx
 * (review batch 7, ت-٣);
 * PlatformMaintenancePanel.tsx re-exports what it always exported.
 */
import { fromBaghdadInput } from "@/lib/baghdad-time";

export type WindowView = {
  id: string;
  scope: "platform" | "service" | "capability" | "merchant" | "store";
  phase: "upcoming" | "active" | "ended" | "cancelled";
  status: string;
  startsAt: string;
  endsAt: string;
  startsAtLocal: string;
  endsAtLocal: string;
  messageAr: string;
  messageEn: string | null;
  affects: string[];
  subject: string;
  merchant: { email: string; businessName: string } | null;
  store: { slug: string; name: string } | null;
  createdByKind: string;
  createdAt: string;
};

type IncidentUpdate = {
  id: string;
  status: string;
  statusLabel: string;
  message: string;
  createdByKind: string;
  createdAt: string;
};

export type IncidentView = {
  id: string;
  status: "investigating" | "identified" | "monitoring" | "resolved";
  statusLabel: string;
  severity: "minor" | "major" | "critical";
  severityLabel: string;
  title: string;
  publicMessage: string;
  affects: string[];
  blocks: boolean;
  startedAt: string;
  resolvedAt: string | null;
  updates: IncidentUpdate[];
};

export { dashboardApi as api } from "@/lib/dashboard-api";

export const input =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm text-codiq-text outline-none focus:border-codiq-accent";

export const label = "mb-1 block text-xs font-bold text-codiq-text-muted";

export const SCOPE_LABELS = {
  platform: "المنصّة كلّها",
  service: "خدمة",
  capability: "قدرة",
  merchant: "تاجر بكلّ متاجره",
  store: "متجر واحد",
} as const;

export const PHASE_LABELS = {
  upcoming: "قادمة",
  active: "جارية الآن",
  ended: "انتهت",
  cancelled: "أُلغيت",
} as const;

export const phaseTone = (phase: WindowView["phase"]) =>
  phase === "active"
    ? "bg-codiq-warning-soft text-codiq-warning"
    : phase === "upcoming"
      ? "bg-codiq-accent-soft text-codiq-accent-on-soft"
      : "bg-codiq-neutral-soft text-codiq-text-secondary";

export const STATUS_OPTIONS: { value: IncidentView["status"]; label: string }[] = [
  { value: "investigating", label: "قيد التحقيق" },
  { value: "identified", label: "حُدّد السبب" },
  { value: "monitoring", label: "قيد المراقبة" },
  { value: "resolved", label: "حُلّ" },
];

export const severityTone = (severity: IncidentView["severity"]) =>
  severity === "critical"
    ? "bg-codiq-danger-soft text-codiq-danger"
    : severity === "major"
      ? "bg-codiq-warning-soft text-codiq-warning"
      : "bg-codiq-neutral-soft text-codiq-text-secondary";

/** Review batch 7, ت-١: a datetime-local wall clock is BAGHDAD's — the server prints it back so. */
export const toIso = fromBaghdadInput;

export const parseCodes = (value: string) =>
  value
    .split(/[,\s،]+/)
    .map((code) => code.trim().toLowerCase())
    .filter(Boolean);
