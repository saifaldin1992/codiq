import "@/i18n/for-owner-home"; // first: its words
import { PlatformPulse } from "@/dashboard/platform-panels"; // below the first screen
import { Button } from "@/components/ui/button";
import { NotRead } from "@/components/ui/not-read";
import {
  Activity,
  ArrowLeft,
  Clock,
  DoorOpen,
  Flag,
  Gift,
  LifeBuoy,
  Mail,
  MessageCircle,
  MessagesSquare,
  Percent,
  ShieldCheck,
  Stamp,
  Store,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Video,
} from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { SectionLabel } from "@/components/ui/section-label";
import { Card } from "@/components/ui/card";
import { LightAtHome } from "@/components/platform-monitoring/light-at-home";
import { usePanelRead } from "@/hooks/usePanelRead";

/**
 * P27-13 (ق-101) — the owner asked for «كل الإشعارات والإحصائيات» on his home
 * page instead of three cards.
 *
 * Every figure here comes from ONE server aggregate. The three cards this
 * replaces each fetched a list and counted it in the browser, which meant «عدد
 * التجار» stopped being true the moment the platform outgrew one page — a number
 * that looked right and was not, which is the exact failure ق-10 exists to stop.
 *
 * The two sections that have no real data source yet are NAMED rather than
 * rendered empty: operational health waits on D-41 (phase 24), and a
 * cross-store activity feed would be a new owner-facing surface over
 * `store_audit_events` that the PG-2 plan deliberately did not open.
 */
interface Overview {
  awaiting: { key: string; count: number; href: string }[];
  scale: { merchants: number; activeMerchants: number; stores: number; activeStores: number };
  commerce: {
    period: { from: string; to: string };
    ordersToday: number;
    sales: { current: number; previous: number };
    commission: { current: number; previous: number };
  };
}

/** One icon per queue of `services/platform-awaiting.ts`; its words are `awaiting.<key>`. */
const AWAITING_ICON = {
  registration_requests: UserCheck,
  upgrade_requests: TrendingUp,
  identity_requests: ShieldCheck,
  brand_agencies: Stamp,
  merchant_messages: MessageCircle,
  escalated_conversations: MessagesSquare,
  message_reports: Flag,
  escalated_tickets: LifeBuoy,
  contact_messages: Mail,
  market_ready: DoorOpen,
  market_stores: Store,
  market_deals: Percent,
  market_reels: Video,
  wheel_prizes: Gift,
} as const;
type Queue = keyof typeof AWAITING_ICON;

const PERIODS = [7, 30, 90] as const;

function Trend({ current, previous }: { current: number; previous: number }) {
  if (previous === 0) {
    // No baseline is NOT «+100%». Saying so would be inventing a comparison.
    return (
      <span className="text-[11px] font-semibold text-codiq-text-muted">
        {t("owner.noPeriodBefore")}
      </span>
    );
  }
  const delta = ((current - previous) / previous) * 100;
  const up = delta >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  const size = Math.abs(delta);
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-bold ${up ? "text-codiq-success" : "text-codiq-danger-hover"}`}
    >
      <Icon className="h-3 w-3" />
      {t("owner.againstBefore", { n: size >= 10 ? Math.round(size) : Math.round(size * 10) / 10 })}
    </span>
  );
}

function AwaitingRow(props: {
  row: Overview["awaiting"][number] & { key: Queue };
  onOpen: () => void;
}) {
  const { key, count } = props.row;
  const Icon = AWAITING_ICON[key];
  return (
    <button
      type="button"
      data-testid={`owner-home-awaiting-${key}`}
      onClick={props.onOpen}
      className="flex w-full items-center gap-4 rounded-[20px] border border-codiq-warning-border bg-codiq-surface px-4 py-3.5 text-right transition hover:border-codiq-warning-border"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-codiq-surface text-codiq-warning">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-codiq-text">
          {t(`awaiting.${key}`)} · {num(count)}
        </span>
        <span className="mt-0.5 block text-[12px] text-codiq-text-muted">
          {t(`awaiting.${key}.hint`)}
        </span>
      </span>
      <ArrowLeft className="h-4 w-4 shrink-0 text-codiq-warning" />
    </button>
  );
}

function Metric({
  label,
  value,
  suffix,
  children,
}: {
  label: string;
  value: string;
  suffix?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card look="lg line">
      <p className="text-[12px] font-semibold text-codiq-text-muted">{label}</p>
      <p className="mt-2 font-display text-2xl font-extrabold text-codiq-text">
        {value}
        {suffix ? (
          <span className="mr-1 text-sm font-semibold text-codiq-text-muted">{suffix}</span>
        ) : null}
      </p>
      {children ? <div className="mt-1.5">{children}</div> : null}
    </Card>
  );
}

export function OwnerHome({ navigate }: { navigate: (path: string) => void }) {
  const [days, setDays] = useState<number>(30);
  const read = usePanelRead<Overview>(`/api/platform/overview?days=${days}`, "overview");
  const overview = read.view;
  const waiting = (overview?.awaiting ?? []).filter(
    (row): row is typeof row & { key: Queue } => row.count > 0 && row.key in AWAITING_ICON
  );

  return (
    <div className="space-y-5" data-testid="owner-home">
      <LightAtHome navigate={navigate} />
      {read.unread ? <NotRead why={read.unread} onRetry={() => void read.reload()} /> : null}

      {/* 1 — what is waiting on HIM. First, because it is the only part he must act on. */}
      <section>
        <SectionLabel icon={Clock}>
          ما ينتظر قرارك
        </SectionLabel>
        <div className="mt-3 space-y-2">
          {overview && waiting.length === 0 ? (
            <p
              data-testid="owner-home-clear"
              className="rounded-[20px] border border-codiq-success-border bg-codiq-success-soft px-4 py-3.5 text-sm font-semibold text-codiq-success"
            >
              لا شيء ينتظر قرارك الآن.
            </p>
          ) : null}
          {waiting.map((row) => (
            <AwaitingRow key={row.key} row={row} onOpen={() => navigate(row.href)} />
          ))}
        </div>
      </section>

      {/* 2 — commercial pulse, over a window he chooses. */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionLabel icon={Activity}>
            
            نبض تجاري
          </SectionLabel>
          <div className="flex gap-1.5">
            {PERIODS.map((option) => (
              <Button
                key={option}
                type="button"
                size="sm"
                variant={days === option ? "default" : "outline"}
                data-testid={`owner-home-period-${option}`}
                onClick={() => setDays(option)}
                className={`h-8 px-3 text-[12px] ${days === option ? "bg-codiq-accent hover:bg-codiq-accent-hover" : ""}`}
              >
                {t(`owner.last.${option}`)}
              </Button>
            ))}
          </div>
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="مبيعات المنصة"
            value={overview ? num(overview.commerce.sales.current) : "—"}
            suffix="د.ع"
          >
            {overview ? (
              <Trend
                current={overview.commerce.sales.current}
                previous={overview.commerce.sales.previous}
              />
            ) : null}
          </Metric>
          <Metric
            label="عمولاتك"
            value={overview ? num(overview.commerce.commission.current) : "—"}
            suffix="د.ع"
          >
            {overview ? (
              <Trend
                current={overview.commerce.commission.current}
                previous={overview.commerce.commission.previous}
              />
            ) : null}
          </Metric>
          <Metric
            label="طلبات اليوم"
            value={overview ? num(overview.commerce.ordersToday) : "—"}
          />
          <Metric label="التجار" value={overview ? num(overview.scale.merchants) : "—"}>
            {overview ? (
              <span className="text-[11px] font-semibold text-codiq-text-muted">
                {num(overview.scale.activeMerchants)} نشط ·{" "}
                {num(overview.scale.activeStores)} متجر نشط
              </span>
            ) : null}
          </Metric>
        </div>
      </section>

      {/* PG-7 — business health, and the one figure that predicts a merchant
          leaving before he leaves. */}
      <section>
        <PlatformPulse />
      </section>
      <p className="flex items-center gap-1.5 text-[11px] text-codiq-text-muted">
        <Store className="h-3 w-3" />
        كل رقم أعلاه مجموع كلّ المتاجر.
      </p>
    </div>
  );
}
