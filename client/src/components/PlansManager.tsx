/**
 * codiq phase 16 — platform-owner plan management. Limits and prices are the server's; this page
 * edits them through the owner API. A plan is archived, never deleted (the default one cannot be).
 */
import { requireWhole } from "@/lib/whole-number";
import {
  EMPTY_PLAN_DRAFT,
  LIMIT_FIELD,
  LIMIT_LABELS,
  PlanSwitchFields,
  commissionBps,
  termsAsText,
  wholeLimits,
} from "./plans/plan-terms";
import { useState } from "react";
import { Archive, ArchiveRestore, Layers3, Plus, Sparkles } from "lucide-react";
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { askFirst } from "@/components/ui/confirm-dialog";
import { accountText, versionPublished } from "@/lib/account";
import { bpsAsPercent } from "@/lib/percent";
import { usePlatformMay } from "@/lib/platform-may";
import { dashboardApi } from "@/lib/dashboard-api";
import { iqd, num, numberFormat as money } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

type PlanRow = {
  id: string;
  code: string;
  name: string;
  monthlyPriceIqd: number;
  commissionBps: number;
  isActive: boolean;
  /** The owner's «توصية المنصة» pick — server-enforced to at most one plan. */
  isRecommended: boolean;
  limits: Record<string, number>;
  /** What the plan opens, as its merchants have it. */
  switches: Record<string, boolean>;
  /** Phase 30: the latest published version, and who is still on an older one. */
  version?: number | null;
  subscribers?: { onCurrentVersion: number; onOlderVersions: number };
};

const api = dashboardApi;

/** One act at a time on a card, and what came of it said on that card. */
function usePlanActs() {
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const run = (work: () => Promise<string | false>) =>
    act(async () => {
      setFailure(null);
      setNotice(null);
      const done = await work();
      if (done) setNotice(done);
      return Boolean(done);
    });
  return { busy, failure, notice, run };
}

function PlanCard({ plan, onSaved }: { plan: PlanRow; onSaved: () => Promise<void> }) {
  const [price, setPrice] = useState(String(plan.monthlyPriceIqd));
  const [commission, setCommission] = useState(bpsAsPercent(plan.commissionBps));
  const [limits, setLimits] = useState(() => termsAsText(plan));
  const isOwner = usePlatformMay()("owner");
  const { busy, failure, notice, run } = usePlanActs();

  const save = () =>
    run(async () => {
      const saved = await api<{ plan: { publishedVersion?: number } }>(
        `/api/platform/plans/${plan.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            monthlyPriceIqd: requireWhole(price, "السعر الشهري"),
            ...(isOwner ? { commissionBps: commissionBps(commission) } : {}),
            limits: wholeLimits(limits),
          }),
        }
      );
      await onSaved();
      const version = saved.plan.publishedVersion;
      return version ? versionPublished(version) : "حُفظت الباقة.";
    });

  /**
   * The single-recommendation rule lives on the server: turning this on clears
   * every other plan inside one transaction, so the UI just re-reads the list.
   */
  const toggleRecommended = () =>
    run(async () => {
      await api(`/api/platform/plans/${plan.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isRecommended: !plan.isRecommended }),
      });
      await onSaved();
      return plan.isRecommended
        ? "أُلغيت التوصية — لن تظهر شارة «توصية المنصة» على أي باقة في صفحة الأسعار."
        : "صارت هذه الباقة «توصية المنصة» في صفحة الأسعار، وأُلغيت التوصية عن بقية الباقات.";
    });

  const toggleArchive = () =>
    run(async () => {
      if (plan.isActive && !(await askFirst("planArchive", plan.name))) return false;
      await api(`/api/platform/plans/${plan.id}/${plan.isActive ? "archive" : "unarchive"}`, {
        method: "POST",
      });
      await onSaved();
      return plan.isActive
        ? "أُرشفت الباقة — لن تُعرض للتجار الجدد، ويستمر مشتركوها الحاليون كما هم."
        : "أُعيد تفعيل الباقة وعادت إلى قائمة الأسعار.";
    });

  return (
    <Card data-testid={`plan-card-${plan.code}`} className={plan.isActive ? "" : "opacity-60"}>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-base font-bold text-codiq-text">{plan.name}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {plan.isRecommended ? (
            <Badge data-testid={`plan-recommended-badge-${plan.code}`} tone="accent">
              توصية المنصة
            </Badge>
          ) : null}
          <Badge
            data-testid={`plan-status-${plan.code}`}
            tone={plan.isActive ? "success" : "danger"}
          >
            {plan.isActive ? "نشطة" : "مؤرشفة"}
          </Badge>
        </div>
      </div>
      <label className="mb-3 block space-y-1.5 text-xs font-semibold text-codiq-text-secondary">
        <span>السعر الشهري (دينار عراقي)</span>
        <Input
          data-testid={`plan-price-${plan.code}`}
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          inputMode="numeric"
          dir="ltr"
        />
      </label>
      {isOwner ? (
        <label className="mb-3 block space-y-1.5 text-xs font-semibold text-codiq-text-secondary">
          <span>عمولة المنصة (٪)</span>
          <Input
            data-testid={`plan-commission-${plan.code}`}
            value={commission}
            onChange={(event) => setCommission(event.target.value)}
            inputMode="decimal"
            dir="ltr"
          />
        </label>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(LIMIT_LABELS).map(([key, label]) => (
          <label key={key} className={LIMIT_FIELD}>
            <span>{label()}</span>
            <Input
              data-testid={`plan-limit-${plan.code}-${key}`}
              value={limits[key] ?? "0"}
              onChange={(event) => setLimits({ ...limits, [key]: event.target.value })}
              inputMode="numeric"
              dir="ltr"
              className="h-8 text-sm"
            />
          </label>
        ))}
      </div>
      <PlanSwitchFields
        limits={limits}
        onChange={setLimits}
        testPrefix={`plan-switch-${plan.code}`}
      />
      <Notice tone="danger" size="sm" className="mt-3">
          {failure}
        </Notice>
      {notice ? (
        <Notice tone="success" size="sm" className="mt-3" testId={`plan-saved-${plan.code}`}>
          {notice}
        </Notice>
      ) : null}
      <Button
        data-testid={`plan-save-${plan.code}`}
        disabled={busy}
        onClick={() => void save()}
        size="sm"
        className="mt-3 w-full bg-codiq-accent text-codiq-on-fill hover:bg-codiq-accent-hover"
      >
        حفظ الباقة
      </Button>
      {/* A real switch (role/aria-checked), not a styled checkbox: the owner picks
          which plan the public pricing grid recommends, and the server allows
          exactly one at a time. */}
      <button
        type="button"
        role="switch"
        data-testid={`plan-recommend-${plan.code}`}
        aria-checked={plan.isRecommended}
        disabled={busy || !plan.isActive}
        onClick={() => void toggleRecommended()}
        className={`mt-2 flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-start text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${plan.isRecommended ? "border-codiq-border-strong bg-codiq-canvas text-codiq-accent-hover" : "border-codiq-border bg-codiq-surface text-codiq-text-secondary hover:bg-codiq-surface-sunken"}`}
      >
        <span className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4" /> توصية المنصة
        </span>
        <span
          aria-hidden="true"
          className={`relative h-5 w-9 shrink-0 rounded-full transition ${plan.isRecommended ? "bg-codiq-accent" : "bg-codiq-border-strong"}`}
        >
          <span
            className={`absolute top-[2px] h-4 w-4 rounded-full bg-codiq-surface shadow transition-[inset-inline-start] duration-200 ${plan.isRecommended ? "start-[18px]" : "start-[2px]"}`}
          />
        </span>
      </button>
      <p className="mt-1.5 text-[11px] leading-5 text-codiq-text-secondary">
        {plan.isActive
          ? "باقة واحدة فقط يمكن أن تحمل هذه الشارة؛ تفعيلها هنا يلغيها عن البقية."
          : "أعِد تفعيل الباقة قبل ترشيحها."}
      </p>
      <Button
        data-testid={`plan-${plan.isActive ? "archive" : "unarchive"}-${plan.code}`}
        disabled={busy}
        hidden={!isOwner}
        onClick={() => void toggleArchive()}
        size="sm"
        variant="outline"
        className={`mt-2 w-full ${plan.isActive ? "border-codiq-danger-border text-codiq-danger hover:bg-codiq-danger-soft" : "border-codiq-border text-codiq-success hover:bg-codiq-success-soft"}`}
      >
        {plan.isActive ? (
          <>
            <Archive className="ml-1 h-4 w-4" /> أرشفة الباقة
          </>
        ) : (
          <>
            <ArchiveRestore className="ml-1 h-4 w-4" /> إلغاء الأرشفة
          </>
        )}
      </Button>
      <p className="mt-2 text-center text-[11px] text-codiq-text-muted">
        {iqd(plan.monthlyPriceIqd)} / شهرياً حالياً
        {plan.version ? ` · الإصدار ${num(plan.version)}` : ""}
      </p>
      {plan.subscribers?.onOlderVersions ? (
        <p
          data-testid={`plan-older-subscribers-${plan.code}`}
          className="mt-1 text-center text-[11px] font-semibold text-codiq-warning"
        >
          {accountText("olderVersions", { count: money.format(plan.subscribers.onOlderVersions) })}
        </p>
      ) : null}
    </Card>
  );
}

function CreatePlanForm({ onCreated }: { onCreated: () => Promise<void> }) {
  const isOwner = usePlatformMay()("owner");
  const [draft, setDraft] = useState(EMPTY_PLAN_DRAFT);
  const { busy, failure, notice, run } = usePlanActs();
  const create = () =>
    run(async () => {
      await api("/api/platform/plans", {
        method: "POST",
        body: JSON.stringify({
          code: draft.code.trim(),
          name: draft.name.trim(),
          monthlyPriceIqd: requireWhole(draft.price, "السعر الشهري"),
          ...(isOwner ? { commissionBps: commissionBps(draft.commission) } : {}),
          sortOrder: requireWhole(draft.sortOrder, "الترتيب"),
          limits: wholeLimits(draft.limits),
        }),
      });
      setDraft(EMPTY_PLAN_DRAFT);
      await onCreated();
      return "أُنشئت الباقة الجديدة وظهرت فوراً في قائمة الأسعار.";
    });

  return (
    <div
      data-testid="plan-create-card"
      className="rounded-[24px] border border-dashed border-codiq-border-strong bg-codiq-surface-sunken p-5"
    >
      <p className="mb-4 flex items-center gap-2 text-sm font-bold text-codiq-text">
        <Plus className="h-4 w-4 text-codiq-accent" /> إنشاء باقة جديدة
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5 text-xs font-semibold text-codiq-text-secondary">
          <span>رمز الباقة (إنجليزي)</span>
          <Input
            data-testid="plan-create-code"
            value={draft.code}
            onChange={(event) => setDraft({ ...draft, code: event.target.value })}
            placeholder="starter"
            dir="ltr"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-semibold text-codiq-text-secondary">
          <span>اسم الباقة</span>
          <Input
            data-testid="plan-create-name"
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <label className="block space-y-1.5 text-xs font-semibold text-codiq-text-secondary">
          <span>السعر الشهري (دينار عراقي)</span>
          <Input
            data-testid="plan-create-price"
            value={draft.price}
            onChange={(event) => setDraft({ ...draft, price: event.target.value })}
            inputMode="numeric"
            dir="ltr"
          />
        </label>
        {isOwner ? (
          <label className="block space-y-1.5 text-xs font-semibold text-codiq-text-secondary">
            <span>عمولة المنصة (٪)</span>
            <Input
              data-testid="plan-create-commission"
              value={draft.commission}
              onChange={(event) => setDraft({ ...draft, commission: event.target.value })}
              inputMode="decimal"
              dir="ltr"
            />
          </label>
        ) : null}
        <label className="block space-y-1.5 text-xs font-semibold text-codiq-text-secondary">
          <span>ترتيب العرض</span>
          <Input
            data-testid="plan-create-sort"
            value={draft.sortOrder}
            onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })}
            inputMode="numeric"
            dir="ltr"
          />
        </label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Object.entries(LIMIT_LABELS).map(([key, label]) => (
          <label key={key} className={LIMIT_FIELD}>
            <span>{label()}</span>
            <Input
              data-testid={`plan-create-limit-${key}`}
              value={draft.limits[key] ?? "0"}
              onChange={(event) =>
                setDraft({ ...draft, limits: { ...draft.limits, [key]: event.target.value } })
              }
              inputMode="numeric"
              dir="ltr"
              className="h-8 text-sm"
            />
          </label>
        ))}
      </div>
      <PlanSwitchFields
        limits={draft.limits}
        onChange={(limits) => setDraft({ ...draft, limits })}
        testPrefix="plan-create-switch"
      />
      <Notice tone="danger" size="sm" className="mt-3" testId="plan-create-error">
          {failure}
        </Notice>
      <Notice tone="success" size="sm" className="mt-3" testId="plan-create-success">
          {notice}
        </Notice>
      <Button
        data-testid="plan-create-submit"
        disabled={busy}
        onClick={() => void create()}
        size="sm"
        className="mt-4 w-full bg-codiq-accent text-codiq-on-fill hover:bg-codiq-accent-hover"
      >
        <Plus className="ml-1 h-4 w-4" /> إنشاء الباقة
      </Button>
    </div>
  );
}

export function PlansManager() {
  const read = usePanelRead<PlanRow[]>("/api/platform/plans", "plans");
  const { view: plans, reload: load } = read;

  return (
    <div className="max-w-[1030px] space-y-5">
      <div className="flex items-center justify-between">
        <SectionLabel icon={Layers3}>
          باقات الاشتراك وحدودها
        </SectionLabel>
        <RefreshButton onClick={() => void load()} />
      </div>
      {read.unread ? <NotRead why={read.unread} onRetry={() => void load()} /> : null}
      {!plans && !read.unread ? <LoadingLine /> : null}
      <div className="grid gap-4 md:grid-cols-3">
        {plans?.map((plan) => (
          <PlanCard key={plan.id} plan={plan} onSaved={load} />
        ))}
      </div>
      {plans ? <CreatePlanForm onCreated={load} /> : null}
    </div>
  );
}
