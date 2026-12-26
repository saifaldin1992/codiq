/**
 * codiq — merchant delivery-rate management (settings ← shipping).
 * A new store starts with the 19 governorates on at one suggested price (ق-476); it receives
 * checkout orders only for governorates enabled here.
 */
import "@/i18n/for-store-desk";
import "@/i18n/for-delivery-rates";
import { governorateLabel } from "@shared/geo/governorates";
import { Truck } from "lucide-react";
import { ApplyToAll, FreeNote, SuggestedNote } from "@/components/delivery-rates/all-rows";
import { FreeFromCard } from "@/components/delivery-rates/free-from";
import { PickupCard } from "@/components/delivery-rates/pickup-card";
import { TermsCard } from "@/components/delivery-rates/terms-card";
import { RateRow } from "@/components/delivery-rates/rate-row";
import {
  EVERY_ROW,
  useDeliveryRates,
  type RateChange,
} from "@/components/delivery-rates/use-rates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { SectionLabel } from "@/components/ui/section-label";
import { t } from "@/i18n";
import { arDeliveryDays as days } from "@/i18n/ar-delivery-days";
import { numberFormat } from "@/lib/locale";

function savedLine(governorate: string, change: RateChange) {
  const label = governorateLabel(governorate);
  return change.days !== undefined
    ? days.saved.replace("{governorate}", label)
    : t("deliveryRates.saved", { governorate: label });
}

export function DeliveryRatesManager({ storeSlug }: { storeSlug?: string }) {
  const { said, ...page } = useDeliveryRates(storeSlug);
  if (!storeSlug)
    return (
      <Notice tone="danger" className="max-w-[760px]">
        {t("deliveryRates.noStore")}
      </Notice>
    );
  const [failure, notice] = said?.tone === "danger" ? [said.text, null] : [null, said?.text];
  return (
    <div className="max-w-[1030px] space-y-5">
      <Card look="xl">
        <SectionLabel icon={Truck} className="mb-2">
          {t("deliveryRates.label")}
        </SectionLabel>
        <h2 className="mb-1 text-xl font-bold text-codiq-text">{t("deliveryRates.title")}</h2>
        <p className="mb-5 text-sm leading-6 text-codiq-text-muted">{t("deliveryRates.hint")}</p>
        <Notice tone="danger" className="mb-4" testId="delivery-error">
          {failure}
        </Notice>
        <Notice tone="success" className="mb-4" testId="delivery-notice">
          {notice}
        </Notice>
        {page.rates === null && !failure ? <LoadingLine /> : null}
        {page.rates ? <Rates {...page} rates={page.rates} /> : null}
      </Card>
      {page.rates ? <FreeFromCard storeSlug={storeSlug} /> : null}
      {page.rates ? <PickupCard storeSlug={storeSlug} /> : null}
      {page.rates ? <TermsCard storeSlug={storeSlug} /> : null}
    </div>
  );
}

type Page = Omit<ReturnType<typeof useDeliveryRates>, "said">;

function Rates({ rates, busy, ...page }: Page & { rates: NonNullable<Page["rates"]> }) {
  const on = rates.filter((rate) => rate.isEnabled).length;
  return (
    <div className="space-y-4">
      <Badge data-testid="delivery-enabled-count" tone="neutral" size="lg">
        {t("deliveryRates.enabled", {
          on: numberFormat.format(on),
          all: numberFormat.format(rates.length),
        })}
      </Badge>
      <SuggestedNote rates={rates} busy={busy !== null} saveAll={page.saveAll} />
      <FreeNote rates={rates} />
      <ApplyToAll busy={busy !== null} saveAll={page.saveAll} onInvalid={page.refuse} />
      <div className="grid gap-2 lg:grid-cols-2">
        {rates.map((rate) => (
          <RateRow
            key={rate.governorate}
            rate={rate}
            label={governorateLabel(rate.governorate)}
            busy={busy === rate.governorate || busy === EVERY_ROW}
            onSave={(change) =>
              void page.saveRow(rate.governorate, change, savedLine(rate.governorate, change))
            }
            onInvalid={page.refuse}
          />
        ))}
      </div>
      <div className="flex items-center justify-between rounded-2xl bg-codiq-neutral-soft px-4 py-3 text-xs font-semibold text-codiq-text-muted">
        <span>{t("deliveryRates.how")}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-codiq-accent"
          onClick={() => void page.load()}
        >
          {t("deliveryRates.reload")}
        </Button>
      </div>
    </div>
  );
}
