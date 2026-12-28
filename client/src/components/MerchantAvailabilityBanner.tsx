/**
 * ق-250 (المرحلة 29-2) — what the platform has to tell this merchant, above
 * everything else on his dashboard: maintenance running now, maintenance
 * coming within the week, and open incidents that touch him.
 *
 * Nothing here is dismissible on purpose: a banner he can close is a banner he
 * closes before reading, and the next call from a customer lands on him. It
 * disappears by itself when the window ends or the incident is resolved.
 */
import { Suspense, useEffect, useState } from "react";
import { CircleAlert, Clock3, Wrench } from "lucide-react";
import { FromTo } from "@/components/FromTo";
import type { OrderLimit } from "@/components/plans/OrderLimitNotice";
import type { FeaturesStopping } from "@/components/plans/FeaturesStoppingNotice";
import type { PlanFit } from "@/components/plans/PlanFitNotice";
import { lazyScreen } from "@/lib/lazy-page";
import { dayFormat } from "@/lib/locale";
import { optional } from "@/lib/net";

type MaintenanceNotice = {
  id: string;
  phase: "upcoming" | "active" | "ended" | "cancelled";
  scope: string;
  subject: string;
  startsAtLocal: string;
  endsAtLocal: string;
  messageAr: string;
  affects: string[];
};
type IncidentNotice = {
  id: string;
  status: string;
  severity: "minor" | "major" | "critical";
  title: string;
  publicMessage: string;
  affects: string[];
  blocks: boolean;
};
/** Phase 30 (ق-269): null while paid up. */
type BillingNotice = {
  state: "past_due" | "suspended";
  paidThrough: string;
  graceEndsAt: string;
} | null;
type Notices = {
  maintenance: MaintenanceNotice[];
  incidents: IncidentNotice[];
  billing?: BillingNotice;
  /** ق-504: null while his orders are far from the month's limit. */
  orderLimit?: OrderLimit | null;
  /** ق-511: null unless a smaller plan leaves some features a day to stop on. */
  featuresStopping?: FeaturesStopping[] | null;
  /** ق-559: null while his plan has room for all he has. */
  planFit?: PlanFit | null;
  /** ق-516: null while he has message codes enough. */
  messageCredit?: { left: number } | null;
};

const OrderLimitNotice = lazyScreen(
  () => import("@/components/plans/OrderLimitNotice"),
  "OrderLimitNotice"
);
const FeaturesStoppingNotice = lazyScreen(
  () => import("@/components/plans/FeaturesStoppingNotice"),
  "FeaturesStoppingNotice"
);
const PlanFitNotice = lazyScreen(
  () => import("@/components/plans/PlanFitNotice"),
  "PlanFitNotice"
);
const LowCreditNotice = lazyScreen(
  () => import("@/components/message-credit/LowCreditNotice"),
  "LowCreditNotice"
);

/** Late or held: he is told plainly, and told that paying brings the store back as it was. */
function BillingBanner({ billing }: { billing: NonNullable<BillingNotice> }) {
  const held = billing.state === "suspended";
  return (
    <div
      role="status"
      data-testid="billing-notice"
      className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${held ? "border-codiq-danger-border bg-codiq-danger-soft text-codiq-danger" : "border-codiq-border bg-codiq-warning-soft text-codiq-warning"}`}
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-bold">
          {held ? "اشتراكك معلَّق — متجرك يظهر للزبائن في وضع الصيانة" : "دفعة اشتراكك متأخّرة"}
        </p>
        <p className="mt-0.5 leading-6">
          {held
            ? "لوحتك تعمل كما هي، ولا تُستقبل طلبات جديدة. سدّد الاشتراك عبر التواصل مع المنصّة، وحين تُسجَّل الدفعة يعود متجرك للزبائن كما تركته."
            : `استحقّت في ${dayFormat.format(new Date(billing.paidThrough))}. متجرك يعمل حتى ${dayFormat.format(new Date(billing.graceEndsAt))}، ثمّ يظهر للزبائن في وضع الصيانة حتى تُسجَّل الدفعة — تواصل مع المنصّة لتسديدها.`}
        </p>
      </div>
    </div>
  );
}

const SEVERITY_LABEL: Record<IncidentNotice["severity"], string> = {
  minor: "طفيف",
  major: "كبير",
  critical: "حرج",
};
const STATUS_LABEL: Record<string, string> = {
  investigating: "قيد التحقيق",
  identified: "حُدّد السبب",
  monitoring: "قيد المراقبة",
  resolved: "حُلّ",
};

export function MerchantAvailabilityBanner({ storeSlug }: { storeSlug?: string }) {
  const [notices, setNotices] = useState<Notices | null>(null);

  useEffect(() => {
    if (!storeSlug) {
      setNotices(null);
      return;
    }
    const slug = storeSlug;
    let cancelled = false;
    async function load() {
      const payload = await optional<Notices>(
        `/api/merchant/stores/${encodeURIComponent(slug)}/availability/notices`
      );
      if (!cancelled) setNotices(payload);
    }
    void load();
    // A window that starts while the dashboard is open must appear without a reload.
    const timer = window.setInterval(() => void load(), 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [storeSlug]);

  if (!notices) return null;
  const { maintenance, incidents, billing, orderLimit, featuresStopping } = notices;
  const { messageCredit, planFit } = notices;
  const plan = billing || orderLimit || featuresStopping || planFit || messageCredit;
  if (!maintenance.length && !incidents.length && !plan) return null;

  return (
    <div className="mx-5 mt-5 space-y-2 sm:mx-8 lg:mx-10" data-testid="availability-banner">
      {billing ? <BillingBanner billing={billing} /> : null}
      {plan && storeSlug ? (
        <Suspense fallback={null}>
          {orderLimit ? <OrderLimitNotice limit={orderLimit} storeSlug={storeSlug} /> : null}
          {featuresStopping ? (
            <FeaturesStoppingNotice rows={featuresStopping} storeSlug={storeSlug} />
          ) : null}
          {planFit ? <PlanFitNotice fit={planFit} storeSlug={storeSlug} /> : null}
          {messageCredit ? (
            <LowCreditNotice left={messageCredit.left} storeSlug={storeSlug} />
          ) : null}
        </Suspense>
      ) : null}
      {incidents.map((incident) => (
        <div
          key={incident.id}
          role="status"
          data-testid={`incident-notice-${incident.id}`}
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${incident.blocks || incident.severity === "critical" ? "border-codiq-danger-border bg-codiq-danger-soft text-codiq-danger" : "border-codiq-border bg-codiq-warning-soft text-codiq-warning"}`}
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-bold">
              {incident.title}{" "}
              <span className="mr-1 rounded-full bg-codiq-surface px-2 py-0.5 text-[11px] font-bold">
                {SEVERITY_LABEL[incident.severity]} ·{" "}
                {STATUS_LABEL[incident.status] ?? incident.status}
              </span>
            </p>
            <p className="mt-0.5 leading-6">{incident.publicMessage}</p>
            {incident.blocks ? (
              <p className="mt-0.5 text-xs font-semibold">
                ما يتأثّر بالحادث متوقّف حتى يُحلّ
                {incident.affects.length ? `: ${incident.affects.join("، ")}` : "."}
              </p>
            ) : null}
          </div>
        </div>
      ))}
      {maintenance.map((row) => (
        <div
          key={row.id}
          role="status"
          data-testid={`maintenance-notice-${row.id}`}
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${row.phase === "active" ? "border-codiq-border bg-codiq-warning-soft text-codiq-warning" : "border-codiq-border bg-codiq-accent-soft text-codiq-accent-on-soft"}`}
        >
          {row.phase === "active" ? (
            <Wrench className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <Clock3 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div>
            <p className="font-bold">
              {row.phase === "active" ? "صيانة جارية" : "صيانة مجدولة"} — {row.subject}{" "}
              <span className="text-xs font-semibold">
                <FromTo from={row.startsAtLocal} to={row.endsAtLocal} />
              </span>{" "}
              <span className="text-xs">(بتوقيت بغداد)</span>
            </p>
            <p className="mt-0.5 leading-6">{row.messageAr}</p>
            {row.affects.length ? (
              <p className="mt-0.5 text-xs font-semibold" dir="ltr">
                {row.affects.join(", ")}
              </p>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
