/** A new plan, on the owner's «الباقات»: among the prices at once, or made for one merchant. */
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { dashboardApi } from "@/lib/dashboard-api";
import { usePlatformMay } from "@/lib/platform-may";
import { requireWhole } from "@/lib/whole-number";
import { PlanLimitFields, PlanListedField } from "./PlanLimitFields";
import { commissionBps, EMPTY_PLAN_DRAFT, PlanSwitchFields, wholeLimits } from "./plan-terms";
import { usePlanActs } from "./use-plan-acts";

type Draft = typeof EMPTY_PLAN_DRAFT;
type Written = "code" | "name" | "price" | "commission" | "sortOrder";
type Change = (part: Partial<Draft>) => void;

/** What he types of it, in order; the commission is the owner's alone. */
const FIELDS: readonly { of: Written; label: MessageKey; testId: string; box: object }[] = [
  {
    ...{ of: "code", label: "planNew.code", testId: "plan-create-code" },
    box: { placeholder: "agreed-1", dir: "ltr" },
  },
  { of: "name", label: "planNew.name", testId: "plan-create-name", box: {} },
  {
    ...{ of: "price", label: "planNew.price", testId: "plan-create-price" },
    box: { inputMode: "numeric", dir: "ltr" },
  },
  {
    ...{ of: "commission", label: "planNew.commission", testId: "plan-create-commission" },
    box: { inputMode: "decimal", dir: "ltr" },
  },
  {
    ...{ of: "sortOrder", label: "planNew.sort", testId: "plan-create-sort" },
    box: { inputMode: "numeric", dir: "ltr" },
  },
];

function WrittenFields(props: { draft: Draft; change: Change; isOwner: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {FIELDS.filter(({ of }) => props.isOwner || of !== "commission").map((field) => (
        <label
          key={field.of}
          className="block space-y-1.5 text-xs font-semibold text-codiq-text-secondary"
        >
          <span>{t(field.label)}</span>
          <Input
            {...field.box}
            data-testid={field.testId}
            value={props.draft[field.of]}
            onChange={(event) => props.change({ [field.of]: event.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

const planOf = (draft: Draft, isOwner: boolean) => ({
  code: draft.code.trim(),
  name: draft.name.trim(),
  monthlyPriceIqd: requireWhole(draft.price, t("planNew.priceName")),
  ...(isOwner ? { commissionBps: commissionBps(draft.commission) } : {}),
  sortOrder: requireWhole(draft.sortOrder, t("planNew.sort")),
  isListed: draft.isListed,
  limits: wholeLimits(draft.limits),
});

export function CreatePlanForm({ onCreated }: { onCreated: () => Promise<void> }) {
  const isOwner = usePlatformMay()("owner");
  const [draft, setDraft] = useState(EMPTY_PLAN_DRAFT);
  const change: Change = (part) => setDraft((held) => ({ ...held, ...part }));
  const { busy, failure, notice, run } = usePlanActs();
  const create = () =>
    run(async () => {
      const body = JSON.stringify(planOf(draft, isOwner));
      await dashboardApi("/api/platform/plans", { method: "POST", body });
      setDraft(EMPTY_PLAN_DRAFT);
      await onCreated();
      return t(draft.isListed ? "planNew.madeListed" : "planNew.madeAlone");
    });

  return (
    <div
      data-testid="plan-create-card"
      className="rounded-[24px] border border-dashed border-codiq-border-strong bg-codiq-surface-sunken p-5"
    >
      <p className="mb-4 flex items-center gap-2 text-sm font-bold text-codiq-text">
        <Plus className="h-4 w-4 text-codiq-accent" /> {t("planNew.title")}
      </p>
      <WrittenFields draft={draft} change={change} isOwner={isOwner} />
      <PlanLimitFields
        limits={draft.limits}
        onChange={(limits) => change({ limits })}
        testPrefix="plan-create-limit"
        className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3"
      />
      <PlanSwitchFields
        limits={draft.limits}
        onChange={(limits) => change({ limits })}
        testPrefix="plan-create-switch"
      />
      <PlanListedField
        listed={draft.isListed}
        onChange={(isListed) => change({ isListed })}
        testId="plan-create-listed"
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
        <Plus className="ml-1 h-4 w-4" /> {t("planNew.make")}
      </Button>
    </div>
  );
}
