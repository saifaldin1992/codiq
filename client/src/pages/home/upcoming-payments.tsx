/**
 * The landing's «قيد العمل» column: the payment methods that are not live yet, as plain chips
 * (CODIQ holds no brand-asset licence), and the notice that no gateway agreement is signed.
 * Split from page.tsx, which is over its size limit; its words are in ar-home-payments.ts.
 */
import { TriangleAlert } from "lucide-react";
import { Reveal } from "@/components/landing/Reveal";
import { t } from "@/i18n";
import { UPCOMING_PAYMENTS } from "./content";

export function UpcomingPayments() {
  return (
    <div>
      <p className="mb-3 text-[13px] font-bold text-codiq-text-muted">
        {t("homePayments.upcoming")}
      </p>
      {/* Neutral typographic chips, not brand logos: CODIQ holds no
          brand-asset licence, and none of these is live yet. */}
      <ul className="grid gap-2.5">
        {UPCOMING_PAYMENTS.map((method, index) => (
          <Reveal as="li" key={method.name} delay={index * 80}>
            <div className="cq-pay flex h-full items-center gap-2.5 rounded-2xl border border-dashed border-codiq-border-strong bg-codiq-surface-sunken px-3.5 py-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-codiq-neutral-soft text-codiq-text-muted">
                <method.icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 text-[13px] font-bold text-codiq-text-secondary">
                {method.name}
              </span>
              <span className="ms-auto shrink-0 rounded-full bg-codiq-neutral-soft px-2 py-0.5 text-[10px] font-bold text-codiq-text-secondary">
                {t("homePayments.soon")}
              </span>
            </div>
          </Reveal>
        ))}
      </ul>
      {/* The disclaimer qualifies the promise (no gateway agreement is signed): its own
          bordered card and alert icon, always on screen whenever the chips are. */}
      <p
        data-testid="payments-disclaimer"
        className="mt-4 flex items-start gap-2.5 rounded-2xl border border-codiq-warning-border bg-codiq-warning-soft px-4 py-3.5 text-[13.5px] font-semibold leading-7 text-codiq-text-secondary"
      >
        <TriangleAlert aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-codiq-warning" />
        <span>
          {t("homePayments.disclaimerBefore")}
          <strong className="font-bold">{t("homePayments.disclaimerNotSigned")}</strong>
          {t("homePayments.disclaimerAfter")}
        </span>
      </p>
    </div>
  );
}
