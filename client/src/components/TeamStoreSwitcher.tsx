/**
 * Phase 32 (ق-276) — the merchant's manager moves between the stores he runs. The server issues
 * a new session bound to the chosen store; the page then reloads inside it.
 */
import { useEffect, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { SelectField } from "@/components/ui/field";
import { dashboardApi } from "@/lib/dashboard-api";
import { optional } from "@/lib/net";

type StoreRow = { slug: string; name: string; isActive: boolean };

export function TeamStoreSwitcher({ current }: { current: string }) {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void optional<{ stores: StoreRow[] }>("/api/merchant/team/stores").then((body) =>
      setStores(body?.stores ?? [])
    );
  }, []);
  if (stores.length < 2) return null;
  function move(storeSlug: string) {
    setError(null);
    dashboardApi<{ redirectTo: string }>("/api/merchant/team/stores/switch", {
      method: "POST",
      body: JSON.stringify({ storeSlug }),
    }).then(
      (body) => window.location.assign(body.redirectTo),
      (failure: Error) => setError(failure.message)
    );
  }
  return (
    <div className="mt-2">
      <label
        className="text-[11px] font-semibold text-codiq-text-muted"
        htmlFor="team-store-switch"
      >
        متاجر التاجر
      </label>
      <SelectField
        id="team-store-switch"
        data-testid="team-store-switch"
        value={current}
        onChange={(event) => void move(event.target.value)}
        fieldSize="sm"
        className="mt-1"
      >
        {stores.map((store) => (
          <option key={store.slug} value={store.slug} disabled={!store.isActive}>
            {store.name}
          </option>
        ))}
      </SelectField>
      <Notice tone="danger" size="sm" className="mt-1">{error}</Notice>
    </div>
  );
}
