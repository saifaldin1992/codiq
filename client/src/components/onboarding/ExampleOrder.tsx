import "@/i18n/for-onboarding"; // first: its words
import type { ReactNode } from "react";
import { ChevronRight, Info, Package } from "lucide-react";
import { governorateLabel } from "@shared/geo/governorates";
import { NumberedSteps } from "@/components/help/numbered-steps";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import type { ExampleOrder as Example } from "@shared/merchant/onboarding";
import type { Start } from "./use-start";

/** ق-469: a store's first order carries this number, written as his order list writes it. */
const FIRST_NUMBER = "1001";

/**
 * PG-8 (ق-76), ق-500 — what an arriving order looks like, drawn from his own product and never
 * inserted: it stays out of his ledger and his reports by construction. It says so plainly, and it
 * leads to the step after it.
 */
export function ExampleOrder({ of, start }: { of: Example; start: Start }) {
  const next = start.state?.steps.find((step) => !step.done && step.key !== "order_preview");
  return (
    <div className="max-w-[720px] space-y-4" data-testid="onboarding-preview">
      <div className="flex items-center gap-2">
        <IconButton
          icon={ChevronRight}
          label={t("example.back")}
          onClick={() => start.leaveExample()}
        />
        <h2 className="text-2xl font-bold text-codiq-text">{t("example.title")}</h2>
      </div>
      <p className="flex items-start gap-3 rounded-2xl bg-codiq-accent-soft p-4 text-sm leading-7 text-codiq-text">
        <Info className="mt-1 h-5 w-5 shrink-0 text-codiq-accent" aria-hidden="true" />
        {t("example.note")}
      </p>
      <Card>
        <div className="flex items-center justify-between gap-3">
          <p className="text-base font-bold text-codiq-text">
            {t("example.order", { number: FIRST_NUMBER })}
          </p>
          <Badge tone="accent">{t("example.badge")}</Badge>
        </div>
        <Bought of={of} pictureUrl={start.pictureUrl(of)} />
        <dl className="space-y-3 border-y border-codiq-border py-3 text-sm">
          <Line name={t("example.customer")}>{t("example.customerName")}</Line>
          {of.governorate ? (
            <Line name={t("example.governorate")}>{governorateLabel(of.governorate)}</Line>
          ) : null}
          <Line name={t("example.delivery")}>{iqd(of.deliveryFeeIqd)}</Line>
        </dl>
        <p className="flex items-center justify-between gap-3 pt-3 font-bold text-codiq-text">
          {t("example.total")}
          <span className="text-xl">{iqd(of.totalIqd)}</span>
        </p>
      </Card>
      <Card>
        <h3 className="mb-3 text-base font-bold text-codiq-text">{t("example.whatNow")}</h3>
        <NumberedSteps steps={[t("example.step1"), t("example.step2")]} />
      </Card>
      <Button
        type="button"
        size="lg"
        className="w-full"
        data-testid="onboarding-preview-close"
        onClick={() => start.leaveExample(next)}
      >
        {next
          ? t("example.next", { step: t(`onboarding.${next.key}.title`) })
          : t("example.understood")}
      </Button>
    </div>
  );
}

function Line({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-codiq-text-muted">{name}</dt>
      <dd className="font-bold text-codiq-text">{children}</dd>
    </div>
  );
}

function Bought({ of, pictureUrl }: { of: Example; pictureUrl: string | null }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
        {pictureUrl ? (
          <img loading="lazy" src={pictureUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Package className="h-6 w-6" aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0">
        <p className="font-bold text-codiq-text">{of.productName}</p>
        <p className="text-sm text-codiq-text-muted">
          {t("example.line", { quantity: of.quantity, price: iqd(of.unitPriceIqd) })}
        </p>
      </div>
    </div>
  );
}
