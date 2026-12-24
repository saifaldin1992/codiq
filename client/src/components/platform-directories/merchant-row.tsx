/**
 * ق-498 — one merchant of the platform's directory: who he is, where he stands, and what may be
 * done to him by whoever is looking. Stopping him needs a written reason (ق-225).
 */
import "@/i18n/for-registrations"; // first: its words
import { useState } from "react";
import { CreditCard, ShieldCheck, ShieldOff, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { usePlatformMay } from "@/lib/platform-may";
import { StopForm } from "./parts";

export type DirectoryMerchant = {
  id: string;
  email: string;
  businessName: string;
  ownerName: string | null;
  phone: string | null;
  isActive: boolean;
  approvalStatus: "pending" | "approved" | "rejected";
  storeCount: number;
  plan: { code: string; name: string } | null;
};

export type MerchantActs = {
  busy: boolean;
  /** Resolves true once it is done. */
  suspend: (merchant: DirectoryMerchant, suspended: boolean, reason: string) => Promise<boolean>;
  decide: (merchant: DirectoryMerchant, action: "approve" | "reject") => unknown;
  openSubscriptions: () => void;
};

function StatusBadge({ merchant }: { merchant: DirectoryMerchant }) {
  if (merchant.approvalStatus === "pending")
    return <Badge tone="warning">{t("directory.waiting")}</Badge>;
  if (merchant.approvalStatus === "rejected")
    return <Badge tone="danger">{t("directory.refused")}</Badge>;
  return merchant.isActive ? (
    <Badge tone="success">{t("directory.active")}</Badge>
  ) : (
    <Badge tone="danger">{t("directory.stopped")}</Badge>
  );
}

function Who({ merchant }: { merchant: DirectoryMerchant }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="truncate text-sm font-bold text-codiq-text">{merchant.businessName}</p>
        <StatusBadge merchant={merchant} />
      </div>
      <p className="mt-1 truncate text-xs text-codiq-text-muted" dir="ltr">
        {merchant.email}
      </p>
      {merchant.ownerName || merchant.phone ? (
        <p
          data-testid={`merchant-contact-${merchant.email}`}
          className="mt-0.5 truncate text-xs text-codiq-text-secondary"
        >
          {merchant.ownerName ?? "—"}
          {merchant.phone ? (
            <>
              {" · "}
              <a href={`tel:${merchant.phone}`} dir="ltr">
                {merchant.phone}
              </a>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** A registration nobody has answered: its decision, for whoever holds it. */
function Decision({ merchant, acts }: { merchant: DirectoryMerchant; acts: MerchantActs }) {
  if (!usePlatformMay()("registrations.approve")) return null;
  return (
    <>
      <Button size="sm" disabled={acts.busy} onClick={() => void acts.decide(merchant, "approve")}>
        {t("registrations.accept")}
      </Button>
      <Button
        size="sm"
        variant="destructive-soft"
        disabled={acts.busy}
        onClick={() => void acts.decide(merchant, "reject")}
      >
        {t("registrations.reject")}
      </Button>
    </>
  );
}

export function MerchantRow({
  merchant,
  acts,
}: {
  merchant: DirectoryMerchant;
  acts: MerchantActs;
}) {
  const [stopping, setStopping] = useState(false);
  const may = usePlatformMay();
  return (
    <Card look="sm" className="flex flex-wrap items-center justify-between gap-3">
      <Who merchant={merchant} />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">
          <Store className="h-3 w-3" /> {t("directory.storeCount", { n: merchant.storeCount })}
        </Badge>
        <Badge tone="accent">{merchant.plan?.name ?? t("directory.noPlan")}</Badge>
        {merchant.approvalStatus === "pending" ? (
          <Decision merchant={merchant} acts={acts} />
        ) : null}
        {merchant.approvalStatus === "approved" ? (
          <Button
            size="sm"
            variant={merchant.isActive ? "destructive-soft" : "default"}
            data-testid={`merchant-${merchant.isActive ? "suspend" : "resume"}-${merchant.id}`}
            disabled={acts.busy}
            onClick={() =>
              merchant.isActive ? setStopping(!stopping) : void acts.suspend(merchant, false, "")
            }
          >
            {merchant.isActive ? <ShieldOff /> : <ShieldCheck />}
            {t(merchant.isActive ? "directory.stopMerchant" : "directory.resumeMerchant")}
          </Button>
        ) : null}
        {may("plans.manage") ? (
          <Button size="sm" variant="outline" onClick={acts.openSubscriptions}>
            <CreditCard /> {t("directory.subscription")}
          </Button>
        ) : null}
      </div>
      {stopping ? (
        <StopForm
          label={t("directory.merchantReason")}
          hint={t("directory.merchantReasonHint")}
          note={t("directory.merchantStopNote")}
          busy={acts.busy}
          onStop={async (reason) => {
            if (await acts.suspend(merchant, true, reason)) setStopping(false);
          }}
          onCancel={() => setStopping(false)}
          testId={`merchant-suspend-confirm-${merchant.id}`}
        />
      ) : null}
    </Card>
  );
}
