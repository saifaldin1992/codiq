/** ق-529 — the stores a fault touched; one of them can be stopped, or started again, from here. */
import "@/i18n/for-platform-directories"; // first: the stop's words
import { useState } from "react";
import { StopForm } from "@/components/platform-directories/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { Row, Rows } from "./pieces";
import type { HitStore, OpenCase } from "./status-types";

type Set = (store: HitStore, status: "active" | "suspended", message?: string) => Promise<boolean>;

function StoreRow({ store, busy, set }: { store: HitStore; busy: boolean; set: Set }) {
  const [asking, setAsking] = useState(false);
  const stopped = store.status === "suspended";
  return (
    <Row
      testId={`hit-store-${store.slug}`}
      title={store.name}
      lines={[t("monitor.storeTimes", { n: store.times })]}
      end={
        <>
          {stopped ? <Badge tone="danger">{t("directory.state.suspended")}</Badge> : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            data-testid={`hit-store-${stopped ? "start" : "stop"}`}
            onClick={() => (stopped ? void set(store, "active") : setAsking(!asking))}
          >
            {t(stopped ? "directory.resumeStore" : "directory.stopStore")}
          </Button>
        </>
      }
      below={
        asking && !stopped ? (
          <StopForm
            label={t("directory.storeReason")}
            hint={t("directory.storeReasonHint")}
            note={t("directory.storeStopNote")}
            busy={busy}
            onStop={async (why) => {
              if (await set(store, "suspended", why)) setAsking(false);
            }}
            onCancel={() => setAsking(false)}
            testId="hit-store-confirm"
          />
        ) : null
      }
    />
  );
}

export function HitStores({ of, reload }: { of: OpenCase; reload: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const set: Set = (store, status, message) =>
    act(async () => {
      setFailure(null);
      await dashboardApi(`/api/platform/stores/${store.slug}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, message: message ?? null }),
      });
      await reload();
    });
  if (!of.stores.length) return null;
  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        aria-expanded={open}
        data-testid="fault-stores"
        onClick={() => setOpen(!open)}
      >
        {t(open ? "monitor.hideStores" : "monitor.showStores")}
      </Button>
      <Notice tone="danger">{failure}</Notice>
      {open ? (
        <Rows>
          {of.stores.map((store) => (
            <StoreRow key={store.slug} store={store} busy={busy} set={set} />
          ))}
        </Rows>
      ) : null}
      {open && of.storeCount > of.stores.length ? (
        <p className="text-xs text-codiq-text-muted">{t("monitor.moreStores")}</p>
      ) : null}
    </div>
  );
}
