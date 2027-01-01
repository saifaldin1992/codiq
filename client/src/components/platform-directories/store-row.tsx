/**
 * ق-498 — one store of the platform's directory: whose it is, how it stands, and what may be done
 * to it by whoever is looking. Its badge and its message limits open under it, one store at a time.
 */
import { useState } from "react";
import { BadgeCheck, ShieldCheck, ShieldOff } from "lucide-react";
import { StoreMessagingCapsPanel } from "@/components/StoreMessagingCapsPanel";
import { OrderMailSwitch } from "./order-mail-switch";
import { StoreVerificationPanel } from "@/components/StoreVerificationPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { usePlatformMay } from "@/lib/platform-may";
import { StopForm } from "./parts";

type StoreStatus = "active" | "paused" | "maintenance" | "suspended" | "closed";

export type DirectoryStore = {
  id: string;
  name: string;
  slug: string;
  /** ق-249: the one named status; `suspended` is the platform's and only the platform lifts it. */
  status: StoreStatus;
  statusMessage: string | null;
  /** MD-6: null unless the platform owner granted the badge. */
  verifiedAt: string | null;
  merchant: { businessName: string; email: string };
  placement: { state: string; cell: { code: string; kind: string } } | null;
};

const TONE = {
  active: "success",
  paused: "accent",
  maintenance: "accent",
  suspended: "danger",
  closed: "danger",
} as const;

export const storeStateName = (status: StoreStatus) => t(`directory.state.${status}`);

export type StoreActs = {
  busy: boolean;
  /** Resolves true once it is done. */
  setStatus: (
    store: DirectoryStore,
    status: "suspended" | "active",
    message: string
  ) => Promise<boolean>;
};

function Which({ store }: { store: DirectoryStore }) {
  const dedicated = store.placement?.cell.kind === "dedicated";
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="truncate text-sm font-bold text-codiq-text">{store.name}</p>
        <Badge data-testid={`platform-store-status-${store.slug}`} tone={TONE[store.status]}>
          {storeStateName(store.status)}
        </Badge>
        {store.verifiedAt ? (
          <Badge tone="accent">
            <BadgeCheck className="h-3 w-3" /> {t("directory.verified")}
          </Badge>
        ) : null}
      </div>
      <p className="mt-1 break-words text-xs text-codiq-text-muted">
        <span dir="ltr">/store/{store.slug}</span> · {store.merchant.businessName} ·{" "}
        <span dir="ltr">{store.merchant.email}</span> ·{" "}
        <span data-testid="platform-store-environment">
          {t(dedicated ? "directory.dedicated" : "directory.shared")}
        </span>
      </p>
      {store.status !== "active" && store.statusMessage ? (
        <p className="mt-1 text-xs text-codiq-text-secondary">«{store.statusMessage}»</p>
      ) : null}
    </div>
  );
}

export function StoreRow({ store, acts }: { store: DirectoryStore; acts: StoreActs }) {
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const stopped = store.status === "suspended";
  return (
    <Card look="sm" className="flex flex-wrap items-center justify-between gap-3">
      <Which store={store} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={open}
          data-testid={`platform-store-details-${store.slug}`}
          onClick={() => setOpen(!open)}
        >
          {t(open ? "directory.detailsHide" : "directory.details")}
        </Button>
        {usePlatformMay()("availability.manage") ? (
          <Button
            type="button"
            size="sm"
            variant={stopped ? "default" : "destructive-soft"}
            data-testid={`platform-store-${stopped ? "resume" : "suspend"}-${store.slug}`}
            disabled={acts.busy}
            onClick={() =>
              stopped ? void acts.setStatus(store, "active", "") : setStopping(!stopping)
            }
          >
            {stopped ? <ShieldCheck /> : <ShieldOff />}
            {t(stopped ? "directory.resumeStore" : "directory.stopStore")}
          </Button>
        ) : null}
      </div>
      {stopping ? (
        <StopForm
          label={t("directory.storeReason")}
          hint={t("directory.storeReasonHint")}
          note={t("directory.storeStopNote")}
          busy={acts.busy}
          onStop={async (message) => {
            if (await acts.setStatus(store, "suspended", message)) setStopping(false);
          }}
          onCancel={() => setStopping(false)}
          testId={`platform-store-suspend-confirm-${store.slug}`}
        />
      ) : null}
      {/* MD-6: per store — the criteria are computed live, a query per row otherwise. */}
      {open ? (
        <div className="w-full">
          <StoreVerificationPanel storeSlug={store.slug} />
          <OrderMailSwitch storeSlug={store.slug} />
          <StoreMessagingCapsPanel storeSlug={store.slug} />
        </div>
      ) : null}
    </Card>
  );
}
