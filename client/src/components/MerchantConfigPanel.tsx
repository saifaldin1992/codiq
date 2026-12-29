/**
 * ق-251 (المرحلة 29-3) — «التهيئة» as the merchant reads it.
 *
 * Every setting the platform knows, with the value that applies to THIS store,
 * who decided it (the platform, his plan, his own account, the store itself), and
 * the whole chain — so «why is my marketing cap 100?» has an answer on the
 * screen. Where the registry gives him a say, he sets his account-wide value
 * here; the server refuses by name anything that would loosen what sits above.
 */
import { t } from "@/i18n";
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardApi as api, failureText } from "@/lib/dashboard-api";
import { say } from "@/lib/protection";
import { Notice } from "@/components/ui/notice";
import { SelectField, } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LoadingLine } from "@/components/ui/loading-line";
import { PanelNotRead } from "@/components/ui/not-read";

type Level = "platform" | "plan" | "merchant" | "store" | "customer";
type Setting = {
  code: string;
  label: string;
  description: string;
  type: "integer" | "boolean";
  rule: "cap" | "allow" | "pref";
  ruleLabel: string;
  value: number | boolean;
  source: Level | "default";
  sourceLabel: string;
  chain: { level: Level; value: number | boolean; label: string }[];
  merchantValue: number | boolean | null;
  canOverride: boolean;
  min?: number;
  max?: number;
};

const valueText = (setting: Pick<Setting, "type">, value: number | boolean) =>
  setting.type === "boolean" ? (value ? "مسموح" : "غير مسموح") : String(value);
const sourceTone = (source: Setting["source"]) =>
  source === "platform"
    ? "bg-codiq-danger-soft text-codiq-danger"
    : source === "plan"
      ? "bg-codiq-accent-soft text-codiq-accent-on-soft"
      : source === "merchant" || source === "store"
        ? "bg-codiq-success-soft text-codiq-success"
        : "bg-codiq-neutral-soft text-codiq-text-secondary";

export function MerchantConfigPanel({ storeSlug }: { storeSlug?: string }) {
  if (!storeSlug)
    return <p className="text-sm text-codiq-text-muted">اختر متجرًا أولًا.</p>;
  return <MerchantConfigCard storeSlug={storeSlug} />;
}

function MerchantConfigCard({ storeSlug }: { storeSlug: string }) {
  const [settings, setSettings] = useState<Setting[] | null>(null);
  // ق-417: his own word covers all his stores, so one store's staff read it and do not change it.
  const [everyStore, setEveryStore] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; failed: boolean } | null>(null);
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/config`;

  const load = useCallback(async () => {
    try {
      const view = await api<{ settings: Setting[]; everyStore: boolean }>(base);
      setSettings(view.settings);
      setEveryStore(view.everyStore);
      setUnread(null);
    } catch (error) {
      setUnread(failureText(error));
    }
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);

  async function save(setting: Setting, raw: string | null) {
    setBusy(setting.code);
    try {
      const value = raw === null ? null : setting.type === "boolean" ? raw === "true" : Number(raw);
      await api(`${base}/${encodeURIComponent(setting.code)}`, {
        method: "PUT",
        body: JSON.stringify({ value }),
      });
      setNotice({
        message:
          raw === null
            ? `أُزيل رأيك في «${setting.label}» — يعود ما فوقه.`
            : `حُفظ «${setting.label}» لكلّ متاجرك.`,
        failed: false,
      });
      setDrafts((current) => ({ ...current, [setting.code]: "" }));
      await load();
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : "تعذر الحفظ.", failed: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-4" data-testid="merchant-config">
      <Card look="xl">
        <h2 className="flex items-center gap-2 text-xl font-bold text-codiq-text">
          <SlidersHorizontal className="h-5 w-5 text-codiq-accent" />
          الحدود
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-codiq-text-muted">
          ما ينطبق على متجرك ومَن قرّره: المنصّة، ثمّ باقتك، ثمّ حسابك، ثمّ المتجر نفسه. تستطيع أن
          تضيّق الحدّ، لا أن توسّعه.
        </p>
        {notice ? (
          <Notice
            tone={notice.failed ? "danger" : "success"}
            className="mt-4"
            testId="config-notice"
          >
            {notice.message}
          </Notice>
        ) : null}
      </Card>
      <Card look="md">
        {!settings ? (
          unread ? (
            <PanelNotRead of={t("menu.limits")} why={unread} onRetry={load} />
          ) : (
            <LoadingLine className="p-4" />
          )
        ) : (
          <ul className="divide-y divide-codiq-border">
            {settings.map((setting) => (
              <li
                key={setting.code}
                className="grid gap-3 px-3 py-4 sm:grid-cols-[minmax(0,1fr)_240px]"
                data-testid={`config-${setting.code}`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-codiq-text">
                    {setting.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-codiq-text-muted">
                    {setting.description}
                  </p>
                  <p className="mt-2 text-sm">
                    <span
                      className="font-bold text-codiq-text"
                      data-testid={`config-value-${setting.code}`}
                    >
                      {valueText(setting, setting.value)}
                    </span>{" "}
                    <Badge
                      size="sm"
                      className={`mr-2 ${sourceTone(setting.source)}`}
                      data-testid={`config-source-${setting.code}`}
                    >
                      {setting.sourceLabel}
                    </Badge>{" "}
                    <span className="text-[11px] text-codiq-text-muted">
                      {setting.ruleLabel}
                    </span>
                  </p>
                  {setting.chain.length ? (
                    <p className="mt-1 text-[11px] text-codiq-text-muted">
                      السلسلة:{" "}
                      {setting.chain
                        .map((entry) => `${entry.label} ${valueText(setting, entry.value)}`)
                        .join(" ← ")}
                    </p>
                  ) : null}
                </div>
                {setting.canOverride && everyStore ? (
                  <div className="flex flex-col gap-2">
                    <span className="text-[11px] font-bold text-codiq-text-secondary">
                      رأيك لكلّ متاجرك
                      {setting.merchantValue !== null
                        ? ` — الآن: ${valueText(setting, setting.merchantValue)}`
                        : ""}
                    </span>
                    {setting.type === "boolean" ? (
                      <SelectField
                        aria-label={t("fieldName.myValue", { name: setting.label })}
                        value={drafts[setting.code] ?? ""}
                        onChange={(event) =>
                          setDrafts({ ...drafts, [setting.code]: event.target.value })
                        }
                        data-testid={`config-input-${setting.code}`}
                      >
                        <option value="">— اختر —</option>
                        <option value="true">مسموح</option>
                        <option value="false">غير مسموح</option>
                      </SelectField>
                    ) : (
                      <NumberField
                        aria-label={t("fieldName.myValue", { name: setting.label })}
                        min={setting.min}
                        max={setting.max}
                        value={drafts[setting.code] ?? ""}
                        onChange={(event) =>
                          setDrafts({ ...drafts, [setting.code]: event.target.value })
                        }
                        dir="ltr"
                        data-testid={`config-input-${setting.code}`}
                      />
                    )}
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy !== null || !(drafts[setting.code] ?? "")}
                        onClick={() => void save(setting, drafts[setting.code] ?? "")}
                        className="bg-codiq-accent hover:bg-codiq-accent-hover"
                        data-testid={`config-save-${setting.code}`}
                      >
                        {busy === setting.code ? (
                          <LoaderCircle className="ml-1 h-4 w-4 animate-spin" />
                        ) : null}
                        حفظ
                      </Button>
                      {setting.merchantValue !== null ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy !== null}
                          onClick={() => void save(setting, null)}
                          data-testid={`config-clear-${setting.code}`}
                        >
                          إزالة رأيي
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <p className="self-center text-[11px] leading-5 text-codiq-text-muted">
                    {say(setting.canOverride ? "everyStoreOnly" : "decidedAbove")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
