/**
 * Platform maintenance and incidents — shared. Split verbatim from PlatformMaintenancePanel.tsx
 * (review batch 7, ت-٣);
 * PlatformMaintenancePanel.tsx re-exports what it always exported.
 */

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

export const input =
  "w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3 py-2 text-sm text-[var(--codiq-text)] outline-none focus:border-[var(--codiq-accent)]";

export const label = "mb-1 block text-xs font-bold text-[var(--codiq-text-muted)]";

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
    ? "bg-[var(--codiq-warning-soft)] text-[var(--codiq-warning)]"
    : phase === "upcoming"
      ? "bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent-on-soft)]"
      : "bg-[var(--codiq-neutral-soft)] text-[var(--codiq-text-secondary)]";

export const STATUS_OPTIONS: { value: IncidentView["status"]; label: string }[] = [
  { value: "investigating", label: "قيد التحقيق" },
  { value: "identified", label: "حُدّد السبب" },
  { value: "monitoring", label: "قيد المراقبة" },
  { value: "resolved", label: "حُلّ" },
];

export const severityTone = (severity: IncidentView["severity"]) =>
  severity === "critical"
    ? "bg-[var(--codiq-danger-soft)] text-[var(--codiq-danger)]"
    : severity === "major"
      ? "bg-[var(--codiq-warning-soft)] text-[var(--codiq-warning)]"
      : "bg-[var(--codiq-neutral-soft)] text-[var(--codiq-text-secondary)]";

/** datetime-local gives a wall-clock string with no zone; the browser's zone is the owner's, and Baghdad is what the server prints back. */
export const toIso = (local: string) => new Date(local).toISOString();

export const parseCodes = (value: string) =>
  value
    .split(/[,\s،]+/)
    .map((code) => code.trim().toLowerCase())
    .filter(Boolean);
