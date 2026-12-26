/**
 * ق-334 (24-ب) — «نطاقك الخاصّ»: the owner types his domain, copies two records to his DNS
 * provider, and the platform does the rest — proof, certificate, and the store going live.
 */
import "@/i18n/for-domains"; // first: its words
import { Globe } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { askDelete } from "@/components/ui/confirm-dialog";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { useDashboardResource } from "@/lib/use-dashboard-resource";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";
import { PlanGate } from "@/components/plans/PlanGate";
import {
  ConnectForm,
  DomainState,
  RecordsTable,
  type Domain,
  type DomainRecord,
} from "./domain-parts";

type Overview = { configured: boolean; domain: Domain | null; records: DomainRecord[] };

function useDomain(storeSlug: string) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/domain`;
  const { data, failure, act } = useDashboardResource<Overview>(base, t("domains.failed"));
  return {
    overview: data,
    failure,
    connect: (hostname: string) =>
      act(() => dashboardApi(base, { method: "POST", body: JSON.stringify({ hostname }) })),
    check: () => act(() => dashboardApi(`${base}/check`, { method: "POST" })),
    remove: () => act(() => dashboardApi(base, { method: "DELETE" })),
  };
}

function Connected({
  domain,
  records,
  hooks,
}: {
  domain: Domain;
  records: DomainRecord[];
  hooks: ReturnType<typeof useDomain>;
}) {
  async function remove() {
    if (
      !(await askDelete(t("domains.removeAsk", { hostname: domain.hostname }), t("domains.remove")))
    )
      return;
    if (await hooks.remove()) notifyDone(t("domains.removed"));
  }
  const waiting = domain.status === "pending_dns" || domain.status === "pending_tls";
  const incomplete = domain.status === "pending_dns" || domain.failingSince !== null;
  return (
    <div className="space-y-3">
      <DomainState domain={domain} />
      {incomplete ? <RecordsTable records={records} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        {waiting || incomplete ? (
          <Button type="button" onClick={() => void hooks.check()} data-testid="domain-check">
            {t("domains.check")}
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={() => void remove()}>
          {t("domains.remove")}
        </Button>
      </div>
      {waiting ? <p className="text-xs text-codiq-text-muted">{t("domains.auto")}</p> : null}
    </div>
  );
}

export function DomainPanel({ storeSlug }: { storeSlug?: string }) {
  const hooks = useDomain(storeSlug ?? "");
  const { overview } = hooks;
  return (
    <Card as="section" look="lg soft" className="space-y-4" data-testid="domain">
      <h2 className="flex items-center gap-2 text-lg font-black text-codiq-text">
        <Globe className="h-5 w-5 text-codiq-accent" /> {t("menu.domain")}
      </h2>
      <p className="text-sm leading-6 text-codiq-text-secondary">{t("domains.intro")}</p>
      <Notice tone="danger">{hooks.failure}</Notice>
      {overview && !overview.configured && !overview.domain ? (
        <p className="text-sm text-codiq-text-muted">{t("domains.notConfigured")}</p>
      ) : null}
      {overview?.domain ? (
        <Connected domain={overview.domain} records={overview.records} hooks={hooks} />
      ) : overview?.configured ? (
        <PlanGate storeSlug={storeSlug} feature="custom_domain">
          <ConnectForm connect={async (hostname) => (await hooks.connect(hostname)) !== null} />
        </PlanGate>
      ) : null}
    </Card>
  );
}
