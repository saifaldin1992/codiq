import "@/i18n/for-owner-home"; // first: its words
import { Button } from "@/components/ui/button";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import {
  Activity,
  ArrowLeft,
  Info,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { num } from "@/lib/locale";
import { SectionLabel } from "@/components/ui/section-label";
import { Card } from "@/components/ui/card";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { usePaged } from "@/messaging/usePaged";

/**
 * PG-7 (ق-75) — business health.
 *
 * The definition comes FROM THE SERVER and is printed on the screen, because a
 * number whose meaning the reader has to guess is a number he will misread. The
 * decision it encodes: «نشط» means SOLD. A merchant who signs in daily and sells
 * nothing is not active — he is the one about to leave, and he is reported as
 * his own figure rather than folded into a healthy-looking total.
 */
interface Pulse {
  windowDays: number;
  definitions: { active: string; stalled: string; neverSold: string };
  active: number;
  stalledCount: number;
  neverSoldCount: number;
  signedInWithoutSelling: number;
  conversion: { registered: number; reachedFirstOrder: number };
  fastestGrowing: { storeId: string; storeName: string; current: number; previous: number }[];
}

type Merchant = { id: string; businessName: string; email: string };

const WINDOWS = [7, 30, 90] as const;

function Figure({
  label,
  value,
  tone,
  hint,
  onOpen,
}: {
  label: string;
  /** Undefined until it is read. */
  value: number | undefined;
  tone: "good" | "warn" | "bad" | "plain";
  hint: string;
  onOpen?: () => void;
}) {
  const colours = {
    good: "border-codiq-success-border bg-codiq-success-soft text-codiq-success",
    warn: "border-codiq-warning-border bg-codiq-surface text-codiq-warning",
    bad: "border-codiq-danger-border bg-codiq-danger-soft text-codiq-danger-hover",
    plain: "border-codiq-border bg-codiq-surface text-codiq-text",
  }[tone];
  return (
    <div className={`rounded-[20px] border p-5 ${colours}`}>
      <p className="text-[12px] font-semibold opacity-80">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-extrabold">
        {value === undefined ? "—" : num(value)}
      </p>
      <p className="mt-1.5 text-[11px] leading-5 opacity-75">{hint}</p>
      {onOpen ? (
        <Button
          variant="text"
          type="button"
          onClick={onOpen}
          className="mt-2 underline underline-offset-4"
        >
          مَن هم؟ <ArrowLeft className="h-3 w-3" />
        </Button>
      ) : null}
    </div>
  );
}

/** 20-2: «مَن هم هؤلاء التجار تحديداً», page after page. */
function PulseCohort(props: { kind: string; days: number; onClose: () => void }) {
  const query = new URLSearchParams({ days: String(props.days), limit: "50" });
  const list = usePaged<Merchant>(`/api/platform/pulse/${props.kind}?${query}`, "merchants");
  const { rows, nextCursor, failure } = list;
  return (
    <div
      className="rounded-[20px] border border-codiq-border-strong bg-codiq-canvas p-5"
      data-testid="pulse-cohort"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-sm font-bold text-codiq-text-secondary">
          <Users className="h-4 w-4" />
          {rows
            ? t(nextCursor ? "owner.cohortShown" : "owner.cohortAll", { n: rows.length })
            : null}
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 text-codiq-text-muted"
          onClick={props.onClose}
        >
          {t("owner.close")}
        </Button>
      </div>
      {failure ? <NotRead why={failure} onRetry={() => void list.reload()} /> : null}
      {!rows && !failure ? <LoadingLine /> : null}
      {rows?.length === 0 ? (
        <p className="mt-2 text-[13px] text-codiq-text-muted">{t("owner.cohortNone")}</p>
      ) : null}
      <ul className="mt-3 space-y-1.5">
        {rows?.map((merchant) => (
          <Card
            as="li"
            look="sm soft"
            key={merchant.id}
            className="flex flex-wrap items-center justify-between gap-2 text-[13px]"
          >
            <span className="font-bold text-codiq-text">{merchant.businessName}</span>
            <span dir="ltr" className="text-[12px] text-codiq-text-muted">
              {merchant.email}
            </span>
          </Card>
        ))}
      </ul>
      <LoadMoreButton
        cursor={nextCursor}
        busy={list.busy}
        onLoad={() => void list.more()}
        testId="pulse-cohort-more"
      />
    </div>
  );
}

/** One period's figures. Until they are read — or when they can't be — each is «—», never 0. */
function PulseOf({ days }: { days: number }) {
  const [cohort, setCohort] = useState<string | null>(null);
  const read = usePanelRead<Pulse>(`/api/platform/pulse?days=${days}`, "pulse");
  const pulse = read.view;

  const conversionRate =
    pulse && pulse.conversion.registered > 0
      ? Math.round((pulse.conversion.reachedFirstOrder / pulse.conversion.registered) * 100)
      : null;

  return (
    <>
      {read.unread ? <NotRead why={read.unread} onRetry={() => void read.reload()} /> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Figure
          label="تجار نشطون"
          value={pulse?.active}
          tone="good"
          hint={pulse?.definitions.active ?? ""}
          onOpen={() => setCohort("active")}
        />
        <Figure
          label="متوقفون"
          value={pulse?.stalledCount}
          tone="bad"
          hint={pulse?.definitions.stalled ?? ""}
          onOpen={() => setCohort("stalled")}
        />
        <Figure
          label="دخل ولم يبع"
          value={pulse?.signedInWithoutSelling}
          tone="warn"
          hint="فتح لوحته خلال المدة ولم يُسجَّل له أي بيع. هذا إنذار مبكر قبل التوقف."
        />
        <Figure
          label="لم يبدأ بعد"
          value={pulse?.neverSoldCount}
          tone="plain"
          hint={pulse?.definitions.neverSold ?? ""}
          onOpen={() => setCohort("never_sold")}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card look="lg line">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-codiq-text-muted">
            <UserPlus className="h-3.5 w-3.5" />
            من التسجيل إلى أول طلب
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-codiq-text">
            {conversionRate === null ? "—" : `${num(conversionRate)}٪`}
          </p>
          <p className="mt-1.5 text-[11px] leading-5 text-codiq-text-muted">
            {pulse
              ? pulse.conversion.registered === 0
                ? "لا تسجيلات جديدة خلال المدة — فلا نسبة تُحسب."
                : `${num(pulse.conversion.reachedFirstOrder)} من ${num(pulse.conversion.registered)} تاجراً سجّلوا خلال المدة وصلوا إلى أول طلب.`
              : ""}
          </p>
        </Card>
        <Card look="lg line">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-codiq-text-muted">
            <TrendingUp className="h-3.5 w-3.5" />
            أسرع المتاجر نمواً
          </p>
          {pulse && pulse.fastestGrowing.length === 0 ? (
            <p className="mt-2 text-[13px] text-codiq-text-muted">لا متجر نما عن المدة السابقة.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {(pulse?.fastestGrowing ?? []).map((store) => (
                <li
                  key={store.storeId}
                  className="flex items-center justify-between gap-3 text-[13px]"
                >
                  <span className="min-w-0 truncate font-bold text-codiq-text">
                    {store.storeName}
                  </span>
                  <span className="shrink-0 font-semibold text-codiq-success">
                    {num(store.previous)} ← {num(store.current)} طلباً
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {cohort ? (
        <PulseCohort key={cohort} kind={cohort} days={days} onClose={() => setCohort(null)} />
      ) : null}
    </>
  );
}

export function PlatformPulse() {
  const [days, setDays] = useState<number>(7);
  return (
    <div className="space-y-5" data-testid="platform-pulse">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionLabel icon={Activity}>صحة المنصة</SectionLabel>
        <div className="flex flex-wrap gap-1.5">
          {WINDOWS.map((option) => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={days === option ? "default" : "outline"}
              data-testid={`pulse-window-${option}`}
              onClick={() => setDays(option)}
              className={`h-8 px-3 text-[12px] ${days === option ? "bg-codiq-accent hover:bg-codiq-accent-hover" : ""}`}
            >
              {t(`owner.last.${option}`)}
            </Button>
          ))}
        </div>
      </div>
      <PulseOf key={days} days={days} />
      <p className="flex items-start gap-1.5 text-[11px] leading-5 text-codiq-text-muted">
        <Info className="mt-0.5 h-3 w-3 shrink-0" />
        الأرقام محسوبة بهذه التعريفات نفسها.
      </p>
    </div>
  );
}
