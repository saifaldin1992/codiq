/**
 * ق-569 — «ملف المنتجات للإعلانات», under the pixels: the one link the merchant pastes in Meta or
 * TikTok, and what is in its file now. Until the platform opens it for his store it isn't shown.
 */
import { Copy, Link2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PlanGateOf } from "@/components/plans/PlanGate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { arIntegrations as words } from "@/i18n/ar-integrations";
import { DashboardApiError, dashboardApi, failureText } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import { copyAndNotify } from "@/lib/notify";
import type { PlanSwitches } from "@/lib/plan-switches";

type AdsCatalog = {
  link: string | null;
  products: number;
  leftOut: { noPicture: number; prescription: number };
};

const notOpenYet = (error: unknown) =>
  error instanceof DashboardApiError && error.code === "CAPABILITY_UNAVAILABLE";

function useAdsCatalog(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/marketing/ads-catalog`;
  const [catalog, setCatalog] = useState<AdsCatalog | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const ask = useCallback(
    async (method: "GET" | "POST") => {
      try {
        setCatalog(await dashboardApi<AdsCatalog>(url, { method }));
        setFailure(null);
      } catch (error) {
        if (!notOpenYet(error)) setFailure(failureText(error, words.catalogFailed));
      }
    },
    [url]
  );
  useEffect(() => {
    void ask("GET");
  }, [ask]);
  return { catalog, failure, make: () => ask("POST") };
}

function Inside({ products, leftOut }: AdsCatalog) {
  const counts = [
    { label: words.catalogIn, value: products, always: true },
    { label: words.catalogNoPicture, value: leftOut.noPicture },
    { label: words.catalogPrescription, value: leftOut.prescription },
  ];
  return (
    <dl className="space-y-1 text-sm text-codiq-text-secondary" data-testid="ads-catalog-counts">
      {counts
        .filter(({ value, always }) => always || value > 0)
        .map(({ label, value }) => (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd className="font-bold tabular-nums text-codiq-text">{num(value)}</dd>
          </div>
        ))}
    </dl>
  );
}

function TheLink({ link }: { link: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <code
        dir="ltr"
        className="min-w-0 flex-1 basis-60 break-all rounded-xl bg-codiq-surface-sunken px-3 py-2 text-xs"
        data-testid="ads-catalog-link"
      >
        {link}
      </code>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void copyAndNotify(link)}
        data-testid="ads-catalog-copy"
      >
        <Copy className="h-4 w-4" /> {words.catalogCopy}
      </Button>
    </div>
  );
}

export function AdsCatalogCard(props: { storeSlug: string; plan: PlanSwitches | null }) {
  const { catalog, failure, make } = useAdsCatalog(props.storeSlug);
  const [busy, setBusy] = useState(false);
  if (!catalog && !failure) return null;
  const press = () => {
    setBusy(true);
    void make().finally(() => setBusy(false));
  };
  return (
    <Card look="xl" className="space-y-4" data-testid="ads-catalog">
      <div className="flex items-center gap-3">
        <IconTile icon={Link2} />
        <div>
          <h2 className="font-bold text-codiq-text">{words.catalog}</h2>
          <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{words.catalogIntro}</p>
        </div>
      </div>
      <Notice tone="danger" testId="ads-catalog-error">
        {failure}
      </Notice>
      {catalog ? (
        <PlanGateOf storeSlug={props.storeSlug} feature="social_pixels" view={props.plan}>
          <div className="space-y-4">
            <Inside {...catalog} />
            {catalog.link ? (
              <TheLink link={catalog.link} />
            ) : (
              <Button type="button" disabled={busy} onClick={press} data-testid="ads-catalog-make">
                {words.catalogMake}
              </Button>
            )}
          </div>
        </PlanGateOf>
      ) : null}
    </Card>
  );
}
