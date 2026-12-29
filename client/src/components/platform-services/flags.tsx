/**
 * Platform services and availability — flags. Split verbatim from PlatformServicesPanel.tsx
 * (review batch 7, ت-٣);
 * PlatformServicesPanel.tsx re-exports what it always exported.
 */
import { useState } from "react";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Flag, ToggleLeft } from "lucide-react";
import { type FeatureFlag, api, label, stateTone } from "./shared";
import { SubjectSelect, subjectName, useServices } from "./subject-picker";
import { PlanSelect, planName, usePlanNames } from "./plan-select";
import { t } from "@/i18n";
import { type Target, TargetPicker } from "@/components/platform-target";
import { NotRead } from "@/components/ui/not-read";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { askReach } from "@/lib/ask-reach";
import { SelectField, TextField } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";
import { Badge } from "@/components/ui/badge";
import { LoadingLine } from "@/components/ui/loading-line";
import { planTitle } from "@shared/plans/plan-name";

const shownAs = (flag: { enabledDefault: boolean }) =>
  stateTone(flag.enabledDefault ? "available" : "coming_soon");

export function FlagsTab({ notify }: { notify: (message: string, failed?: boolean) => void }) {
  const services = useServices();
  const plans = usePlanNames();
  const read = usePanelRead<FeatureFlag[]>("/api/platform/feature-flags", "flags");
  const { view: flags, reload: load } = read;
  const { busy, act } = useAct((why) => notify(why, true));
  const [target, setTarget] = useState<Target | null>(null);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [rule, setRule] = useState({
    flag: "",
    scope: "merchant",
    target: "",
    percentage: "10",
    enabled: true,
  });

  /** ق-496: whom a rule reaches when it is not for one merchant or one store. */
  const wide = () => {
    if (rule.scope === "global") return { who: t("reach.everyone"), audience: {} };
    if (rule.scope === "percentage") {
      const share = Number(rule.percentage);
      return { who: t("reach.ruleShare", { n: share }), audience: { share } };
    }
    if (rule.scope !== "plan") return null;
    const name = planName(plans, rule.target);
    return { who: planTitle(name), audience: { plan: rule.target } };
  };
  const agreed = () => {
    const reach = wide();
    if (!reach) return true;
    const words = rule.enabled ? "reach.ruleOpen" : "reach.ruleClose";
    const question = t(words, { name: subjectName(services, rule.flag), who: reach.who });
    return askReach(question, t("reach.ruleYes"), reach.audience);
  };

  const createFlag = () =>
    act(async () => {
      await api(`/api/platform/feature-flags/${encodeURIComponent(code.trim())}`, {
        method: "PUT",
        body: JSON.stringify({ description, enabledDefault: false }),
      });
      notify("أُضيفت الميزة إلى القائمة. تبقى مطفأة حتى تفتحها بقاعدة.");
      setCode("");
      setDescription("");
      await load();
    });
  const addRule = () =>
    act(async () => {
      if (!(await agreed())) return;
      const body: Record<string, unknown> = { scope: rule.scope, enabled: rule.enabled };
      if (rule.scope === "merchant" || rule.scope === "beta") body.merchantEmail = target?.value;
      if (rule.scope === "store") body.storeSlug = target?.value;
      if (rule.scope === "plan") body.planCode = rule.target;
      if (rule.scope === "percentage") body.percentage = Number(rule.percentage);
      await api(`/api/platform/feature-flags/${encodeURIComponent(rule.flag)}/rules`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      notify("حُفظت القاعدة.");
      setTarget(null);
      await load();
    });
  const chosen = () => {
    if (rule.scope === "plan") return Boolean(rule.target);
    return rule.scope === "global" || rule.scope === "percentage" || Boolean(target);
  };
  const removeRule = (flag: string, ruleId: string) =>
    act(async () => {
      if (!(await askFirst("flagRule"))) return;
      await api(
        `/api/platform/feature-flags/${encodeURIComponent(flag)}/rules/${encodeURIComponent(ruleId)}`,
        { method: "DELETE" }
      );
      notify("حُذفت القاعدة.");
      await load();
    });

  return (
    <div className="space-y-5" data-testid="flags-tab">
      <div className="grid gap-3 rounded-[20px] border border-codiq-border bg-codiq-surface-sunken p-4 sm:grid-cols-[1fr_2fr_auto]">
        <SubjectSelect
          services={services}
          kind="capability"
          label={t("subjects.feature")}
          labelClass={label}
          value={code}
          onChange={setCode}
          testId="flag-code"
        />
        <label className="block">
          <span className={label}>الوصف</span>
          <TextField value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <Button
          type="button"
          size="sm"
          className="self-end bg-codiq-accent hover:bg-codiq-accent-hover"
          disabled={busy || !code.trim()}
          onClick={() => void createFlag()}
          data-testid="flag-create"
        >
          <Flag className="ml-1 h-4 w-4" />
          أنشئ
        </Button>
      </div>
      <div className="grid gap-3 rounded-[20px] border border-codiq-border bg-codiq-surface-sunken p-4 sm:grid-cols-5">
        <label className="block">
          <span className={label}>{t("subjects.feature")}</span>
          <SelectField
            value={rule.flag}
            onChange={(e) => setRule({ ...rule, flag: e.target.value })}
            data-testid="rule-flag"
          >
            <option value="">— اختر —</option>
            {(flags ?? []).map((flag) => (
              <option key={flag.code} value={flag.code}>
                {subjectName(services, flag.code)}
              </option>
            ))}
          </SelectField>
        </label>
        <label className="block">
          <span className={label}>على من</span>
          <SelectField
            value={rule.scope}
            onChange={(e) => {
              setRule({ ...rule, scope: e.target.value, target: "" });
              setTarget(null);
            }}
            data-testid="rule-scope"
          >
            <option value="merchant">تاجر</option>
            <option value="beta">تاجر تجريبيّ</option>
            <option value="store">متجر</option>
            <option value="plan">باقة</option>
            <option value="percentage">نسبة</option>
            <option value="global">الجميع</option>
          </SelectField>
        </label>
        {rule.scope === "percentage" ? (
          <label className="block">
            <span className={label}>النسبة %</span>
            <NumberField
              min={0}
              max={100}
              value={rule.percentage}
              onChange={(e) => setRule({ ...rule, percentage: e.target.value })}
            />
          </label>
        ) : rule.scope === "global" ? (
          <div />
        ) : (
          <div>
            <span className={label}>
              {rule.scope === "plan"
                ? t("subjects.plan")
                : t(rule.scope === "store" ? "target.store" : "target.merchant")}
            </span>
            {rule.scope === "plan" ? (
              <PlanSelect
                plans={plans}
                value={rule.target}
                onChange={(target) => setRule({ ...rule, target })}
                empty={t("subjects.choose")}
                testId="rule-plan"
              />
            ) : (
              <TargetPicker
                kind={rule.scope === "store" ? "store" : "merchant"}
                target={target}
                onChange={setTarget}
                testId="rule-target"
              />
            )}
          </div>
        )}
        <label className="flex items-end gap-2 pb-2 text-sm font-bold text-codiq-text-secondary">
          <input
            type="checkbox"
            checked={rule.enabled}
            onChange={(e) => setRule({ ...rule, enabled: e.target.checked })}
            className="h-4 w-4"
          />{" "}
          مفتوح
        </label>
        <Button
          type="button"
          size="sm"
          className="self-end bg-codiq-accent hover:bg-codiq-accent-hover"
          disabled={busy || !rule.flag || !chosen()}
          onClick={() => void addRule()}
          data-testid="rule-add"
        >
          <ToggleLeft className="ml-1 h-4 w-4" />
          أضف قاعدة
        </Button>
      </div>
      {read.unread ? <NotRead why={read.unread} onRetry={() => void load()} /> : null}
      {read.unread ? null : !flags ? (
        <LoadingLine />
      ) : flags.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">
          لا شيء على دفعات الآن — كلّ ميزة متاحة تصل الجميع مباشرةً.
        </p>
      ) : (
        <ul className="space-y-3">
          {flags.map((flag) => (
            <li
              key={flag.code}
              className="rounded-[20px] border border-codiq-border p-4"
              data-testid={`flag-${flag.code}`}
            >
              <p className="text-sm font-bold text-codiq-text">
                {subjectName(services, flag.code)}{" "}
                <Badge size="sm" className={shownAs(flag)}>
                  {flag.enabledDefault ? "مفتوح افتراضاً" : "مطفأ افتراضاً"}
                </Badge>
              </p>
              {flag.description ? (
                <p className="text-xs text-codiq-text-muted">{flag.description}</p>
              ) : null}
              <ul className="mt-2 space-y-1 text-xs text-codiq-text-secondary">
                {flag.rules.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span>
                      {r.scope === "global"
                        ? "الجميع"
                        : r.scope === "percentage"
                          ? t("reach.ruleShare", { n: r.percentage ?? 0 })
                          : r.scope === "plan"
                            ? planTitle(r.plan?.name ?? "")
                            : r.scope === "store"
                              ? `متجر ${r.store?.slug ?? ""}`
                              : `تاجر ${r.merchant?.email ?? ""}`}{" "}
                      ← {r.enabled ? "مفتوح" : "مغلق"}
                    </span>
                    <Button
                      variant="text"
                      type="button"
                      className="underline text-codiq-danger"
                      disabled={busy}
                      onClick={() => void removeRule(flag.code, r.id)}
                    >
                      حذف
                    </Button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
