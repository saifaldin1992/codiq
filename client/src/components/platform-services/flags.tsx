/**
 * Platform services and availability — flags. Split verbatim from PlatformServicesPanel.tsx
 * (review batch 7, ت-٣);
 * PlatformServicesPanel.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Flag, ToggleLeft } from "lucide-react";
import { type FeatureFlag, api, label, input, stateTone } from "./shared";

export function FlagsTab({ notify }: { notify: (message: string, failed?: boolean) => void }) {
  const [flags, setFlags] = useState<FeatureFlag[] | null>(null);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [rule, setRule] = useState({
    flag: "",
    scope: "merchant",
    target: "",
    percentage: "10",
    enabled: true,
  });
  const load = useCallback(async () => {
    try {
      setFlags((await api<{ flags: FeatureFlag[] }>("/api/platform/feature-flags")).flags);
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تحميل الأعلام.", true);
    }
  }, [notify]);
  useEffect(() => {
    void load();
  }, [load]);

  async function createFlag() {
    try {
      await api(`/api/platform/feature-flags/${encodeURIComponent(code.trim())}`, {
        method: "PUT",
        body: JSON.stringify({ description, enabledDefault: false }),
      });
      notify("أُنشئ العلم — مطفأ افتراضاً حتى تفتحه بقاعدة.");
      setCode("");
      setDescription("");
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر إنشاء العلم.", true);
    }
  }
  async function addRule() {
    try {
      const body: Record<string, unknown> = { scope: rule.scope, enabled: rule.enabled };
      if (rule.scope === "merchant" || rule.scope === "beta") body.merchantEmail = rule.target;
      if (rule.scope === "store") body.storeSlug = rule.target;
      if (rule.scope === "plan") body.planCode = rule.target;
      if (rule.scope === "percentage") body.percentage = Number(rule.percentage);
      await api(`/api/platform/feature-flags/${encodeURIComponent(rule.flag)}/rules`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      notify("أُضيفت القاعدة.");
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر إضافة القاعدة.", true);
    }
  }
  async function removeRule(flag: string, ruleId: string) {
    try {
      await api(
        `/api/platform/feature-flags/${encodeURIComponent(flag)}/rules/${encodeURIComponent(ruleId)}`,
        { method: "DELETE" }
      );
      notify("حُذفت القاعدة.");
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر الحذف.", true);
    }
  }

  return (
    <div className="space-y-5" data-testid="flags-tab">
      <div className="grid gap-3 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4 sm:grid-cols-[1fr_2fr_auto]">
        <label className="block">
          <span className={label}>رمز العلم (رمز القدرة عادةً)</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="delivery.manifest"
            className={input}
            dir="ltr"
            data-testid="flag-code"
          />
        </label>
        <label className="block">
          <span className={label}>الوصف</span>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={input}
          />
        </label>
        <Button
          type="button"
          size="sm"
          className="self-end rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
          disabled={!code.trim()}
          onClick={() => void createFlag()}
          data-testid="flag-create"
        >
          <Flag className="ml-1 h-4 w-4" />
          أنشئ
        </Button>
      </div>
      <div className="grid gap-3 rounded-[20px] border border-[var(--codiq-border)] bg-[var(--codiq-surface-sunken)] p-4 sm:grid-cols-5">
        <label className="block">
          <span className={label}>العلم</span>
          <select
            value={rule.flag}
            onChange={(e) => setRule({ ...rule, flag: e.target.value })}
            className={input}
            data-testid="rule-flag"
          >
            <option value="">— اختر —</option>
            {(flags ?? []).map((flag) => (
              <option key={flag.code} value={flag.code}>
                {flag.code}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={label}>النطاق</span>
          <select
            value={rule.scope}
            onChange={(e) => setRule({ ...rule, scope: e.target.value })}
            className={input}
            data-testid="rule-scope"
          >
            <option value="merchant">تاجر</option>
            <option value="beta">تاجر تجريبيّ</option>
            <option value="store">متجر</option>
            <option value="plan">خطّة</option>
            <option value="percentage">نسبة</option>
            <option value="global">الجميع</option>
          </select>
        </label>
        {rule.scope === "percentage" ? (
          <label className="block">
            <span className={label}>النسبة %</span>
            <input
              type="number"
              min={0}
              max={100}
              value={rule.percentage}
              onChange={(e) => setRule({ ...rule, percentage: e.target.value })}
              className={input}
            />
          </label>
        ) : rule.scope === "global" ? (
          <div />
        ) : (
          <label className="block">
            <span className={label}>
              {rule.scope === "store"
                ? "رابط المتجر"
                : rule.scope === "plan"
                  ? "رمز الخطّة"
                  : "بريد التاجر"}
            </span>
            <input
              value={rule.target}
              onChange={(e) => setRule({ ...rule, target: e.target.value })}
              className={input}
              dir="ltr"
              data-testid="rule-target"
            />
          </label>
        )}
        <label className="flex items-end gap-2 pb-2 text-sm font-bold text-[var(--codiq-text-secondary)]">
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
          className="self-end rounded-xl bg-[var(--codiq-accent)] hover:bg-[var(--codiq-accent-hover)]"
          disabled={!rule.flag}
          onClick={() => void addRule()}
          data-testid="rule-add"
        >
          <ToggleLeft className="ml-1 h-4 w-4" />
          أضف قاعدة
        </Button>
      </div>
      {!flags ? (
        <p className="text-sm text-[var(--codiq-text-muted)]">جارٍ التحميل…</p>
      ) : flags.length === 0 ? (
        <p className="text-sm text-[var(--codiq-text-muted)]">
          لا أعلام بعد — كلّ قدرةٍ متاحة تُطرح للجميع مباشرةً.
        </p>
      ) : (
        <ul className="space-y-3">
          {flags.map((flag) => (
            <li
              key={flag.code}
              className="rounded-[20px] border border-[var(--codiq-border)] p-4"
              data-testid={`flag-${flag.code}`}
            >
              <p className="text-sm font-bold text-[var(--codiq-text)]" dir="ltr">
                {flag.code}{" "}
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${flag.enabledDefault ? stateTone("available") : stateTone("coming_soon")}`}
                >
                  {flag.enabledDefault ? "مفتوح افتراضاً" : "مطفأ افتراضاً"}
                </span>
              </p>
              {flag.description ? (
                <p className="text-xs text-[var(--codiq-text-muted)]">{flag.description}</p>
              ) : null}
              <ul className="mt-2 space-y-1 text-xs text-[var(--codiq-text-secondary)]">
                {flag.rules.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span>
                      {r.scope === "global"
                        ? "الجميع"
                        : r.scope === "percentage"
                          ? `${r.percentage}% من التجّار`
                          : r.scope === "plan"
                            ? `خطّة ${r.plan?.name ?? ""}`
                            : r.scope === "store"
                              ? `متجر ${r.store?.slug ?? ""}`
                              : `تاجر ${r.merchant?.email ?? ""}`}{" "}
                      → {r.enabled ? "مفتوح" : "مغلق"}
                    </span>
                    <button
                      type="button"
                      className="text-[var(--codiq-danger)] underline"
                      onClick={() => void removeRule(flag.code, r.id)}
                    >
                      حذف
                    </button>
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
