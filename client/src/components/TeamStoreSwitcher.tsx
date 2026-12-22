/**
 * Phase 32 (ق-276) — the merchant's manager moves between the stores he runs. The server issues
 * a new session bound to the chosen store; the page then reloads inside it.
 */
import { useEffect, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { SelectField } from "@/components/ui/field";

type StoreRow = { slug: string; name: string; isActive: boolean };

export function TeamStoreSwitcher({ current }: { current: string }) {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void fetch("/api/merchant/team/stores", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => setStores(body?.stores ?? []))
      .catch(() => setStores([]));
  }, []);
  if (stores.length < 2) return null;
  async function move(storeSlug: string) {
    setError(null);
    const response = await fetch("/api/merchant/team/stores/switch", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ storeSlug }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) return setError(body?.error?.message ?? "تعذّر الانتقال إلى المتجر.");
    window.location.assign(body.redirectTo);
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
      {error ? <Notice tone="danger" size="sm" className="mt-1">{error}</Notice> : null}
    </div>
  );
}
