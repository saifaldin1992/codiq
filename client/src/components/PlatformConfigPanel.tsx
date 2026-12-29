/**
 * ق-251 (المرحلة 29-3) — the «التهيئة» tab of the owner's «الخدمات والإتاحة»:
 * the closed registry of settings, each with its rule, its default, the levels
 * that may speak, and the platform's own value — a ceiling for caps, a lock for
 * permissions. No free key/value: what is not in the registry cannot be typed.
 */
import { t } from "@/i18n";
import { askReach } from "@/lib/ask-reach";
import { useState } from "react";
import { LoaderCircle, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardApi as api } from "@/lib/dashboard-api";
import { SelectField, } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { num } from "@/lib/locale";

type Setting = {
  code: string;
  label: string;
  description: string;
  type: "integer" | "boolean";
  rule: "cap" | "allow" | "pref";
  ruleLabel: string;
  default: number | boolean;
  levels: string[];
  levelLabels: string[];
  platformValue: number | boolean | null;
  min?: number;
  max?: number;
};

const valueText = (setting: Pick<Setting, "type">, value: number | boolean | null) =>
  value === null
    ? "—"
    : setting.type === "boolean"
      ? value
        ? "مسموح"
        : "غير مسموح"
      : num(Number(value));

export function ConfigTab({ notify }: { notify: (message: string, failed?: boolean) => void }) {
  const read = usePanelRead<Setting[]>("/api/platform/config", "settings");
  const { view: settings, reload: load } = read;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  /** ق-496: a value here is every merchant's: it asks, and says how many it reaches. */
  const agreed = (setting: Setting, value: number | boolean | null) =>
    value === null
      ? askReach(t("reach.configClear", { name: setting.label }), t("reach.configClearYes"))
      : askReach(
          t("reach.config", { name: setting.label, value: valueText(setting, value) }),
          t("reach.configYes")
        );

  async function save(setting: Setting, raw: string | null) {
    setBusy(setting.code);
    try {
      const value = raw === null ? null : setting.type === "boolean" ? raw === "true" : Number(raw);
      if (!(await agreed(setting, value))) return;
      await api(`/api/platform/config/${encodeURIComponent(setting.code)}`, {
        method: "PUT",
        body: JSON.stringify({ value }),
      });
      notify(
        raw === null
          ? `أُزيلت قيمة المنصّة لـ«${setting.label}» — يعود الافتراضيّ.`
          : `حُفظت قيمة المنصّة لـ«${setting.label}» — تصل كلّ التجّار الآن.`
      );
      setDrafts((current) => ({ ...current, [setting.code]: "" }));
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر الحفظ.", true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4" data-testid="config-tab">
      <p className="flex items-center gap-2 text-sm font-bold text-codiq-text">
        <SlidersHorizontal className="h-4 w-4 text-codiq-accent" /> حدود المنصّة
      </p>
      <p className="text-xs leading-5 text-codiq-text-muted">
        المنصّة ← الباقة ← التاجر ← المتجر ← الزبون. ما تكتبه هنا يغلب كلّ الباقات؛ اتركه فارغاً
        ليبقى كما هو.
      </p>
      {read.unread ? <NotRead why={read.unread} onRetry={() => void load()} /> : null}
      {read.unread ? null : !settings ? (
        <LoadingLine />
      ) : (
        <ul className="divide-y divide-codiq-border rounded-[20px] border border-codiq-border">
          {settings.map((setting) => (
            <li
              key={setting.code}
              className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_260px]"
              data-testid={`platform-config-${setting.code}`}
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-codiq-text">{setting.label}</p>
                <p className="mt-0.5 text-xs leading-5 text-codiq-text-muted">
                  {setting.description}
                </p>
                <p className="mt-1 text-[11px] text-codiq-text-secondary">
                  {setting.ruleLabel} · الافتراضيّ {valueText(setting, setting.default)} · يتكلّم
                  فيه: {setting.levelLabels.join("، ")}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold text-codiq-text-secondary">
                  قيمة المنصّة — الآن:{" "}
                  <span data-testid={`platform-config-value-${setting.code}`}>
                    {valueText(setting, setting.platformValue)}
                  </span>
                </span>
                {setting.type === "boolean" ? (
                  <SelectField
                    aria-label={t("fieldName.platformValue", { name: setting.label })}
                    value={drafts[setting.code] ?? ""}
                    onChange={(event) =>
                      setDrafts({ ...drafts, [setting.code]: event.target.value })
                    }
                    data-testid={`platform-config-input-${setting.code}`}
                  >
                    <option value="">— اختر —</option>
                    <option value="true">مسموح</option>
                    <option value="false">غير مسموح</option>
                  </SelectField>
                ) : (
                  <NumberField
                    aria-label={t("fieldName.platformValue", { name: setting.label })}
                    min={setting.min}
                    max={setting.max}
                    value={drafts[setting.code] ?? ""}
                    onChange={(event) =>
                      setDrafts({ ...drafts, [setting.code]: event.target.value })
                    }
                    dir="ltr"
                    data-testid={`platform-config-input-${setting.code}`}
                  />
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy !== null || !(drafts[setting.code] ?? "")}
                    onClick={() => void save(setting, drafts[setting.code] ?? "")}
                    className="bg-codiq-accent hover:bg-codiq-accent-hover"
                    data-testid={`platform-config-save-${setting.code}`}
                  >
                    {busy === setting.code ? (
                      <LoaderCircle className="ml-1 h-4 w-4 animate-spin" />
                    ) : null}
                    حفظ
                  </Button>
                  {setting.platformValue !== null ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() => void save(setting, null)}
                      data-testid={`platform-config-clear-${setting.code}`}
                    >
                      إزالة
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
