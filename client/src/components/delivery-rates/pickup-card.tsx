/** ق-525 — «استلام من المتجر»: on or off, and the place the shopper comes to. */
import { useEffect, useState, type FormEvent } from "react";
import { Crosshair } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { decimalNumber } from "@/lib/whole-number";

type Place = { latitude: number | null; longitude: number | null; addressLine: string | null };
type Pickup = Place & { enabled: boolean };
type Reply = { pickup: Pickup };
type Draft = { enabled: boolean; latitude: string; longitude: string; addressLine: string };
type Said = { tone: "success" | "danger"; text: string } | null;

const draftOf = ({ enabled, latitude, longitude, addressLine }: Pickup): Draft => ({
  enabled,
  latitude: latitude === null ? "" : String(latitude),
  longitude: longitude === null ? "" : String(longitude),
  addressLine: addressLine ?? "",
});

/** A coordinate as typed: null when the box is empty, NaN when it holds no number. */
const degrees = (typed: string) => (typed.trim() ? (decimalNumber(typed) ?? NaN) : null);

/** What is wrong with it before it is sent; null when nothing is. */
function problemOf({ enabled }: Draft, latitude: number | null, longitude: number | null) {
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) return t("pickupSet.badPlace");
  if ((latitude === null) !== (longitude === null)) return t("pickupSet.badPlace");
  return enabled && latitude === null ? t("pickupSet.needsPlace") : null;
}

function usePickup(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/pickup`;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  const refuse = (text: string) => setSaid({ tone: "danger", text });
  useEffect(() => {
    let live = true;
    dashboardApi<Reply>(url, undefined, t("deliveryRates.failed")).then(
      ({ pickup }) => live && setDraft(draftOf(pickup)),
      (error: Error) => live && setSaid({ tone: "danger", text: error.message })
    );
    return () => {
      live = false;
    };
  }, [url]);
  const set = (part: Partial<Draft>) => setDraft((now) => now && { ...now, ...part });
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const [latitude, longitude] = [degrees(draft.latitude), degrees(draft.longitude)];
    const problem = problemOf(draft, latitude, longitude);
    if (problem) return refuse(problem);
    setBusy(true);
    setSaid(null);
    try {
      const body = JSON.stringify({ ...draft, latitude, longitude });
      const headers = { "content-type": "application/json" };
      const init = { method: "PUT", headers, body };
      const { pickup } = await dashboardApi<Reply>(url, init, t("deliveryRates.failed"));
      setDraft(draftOf(pickup));
      const text = t(pickup.enabled ? "pickupSet.savedOn" : "pickupSet.savedOff");
      setSaid({ tone: "success", text });
    } catch (error) {
      refuse((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const here = () =>
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) =>
        set({ latitude: coords.latitude.toFixed(6), longitude: coords.longitude.toFixed(6) }),
      () => refuse(t("pickupSet.noPlace"))
    );
  return { draft, set, save, here, busy, said };
}

type Fields = Pick<ReturnType<typeof usePickup>, "set" | "here"> & { draft: Draft };

export function PickupCard({ storeSlug }: { storeSlug: string }) {
  const { draft, set, save, here, busy, said } = usePickup(storeSlug);
  return (
    <Card look="xl" data-testid="pickup-set">
      <h2 className="text-lg font-bold text-codiq-text">{t("pickupSet.title")}</h2>
      <p className="mt-1 text-sm leading-6 text-codiq-text-muted">{t("pickupSet.hint")}</p>
      <Notice tone={said?.tone ?? "success"} className="mt-3" testId="pickup-set-said">
        {said?.text}
      </Notice>
      {draft ? (
        <form className="mt-4 space-y-4" onSubmit={(event) => void save(event)}>
          <label className="flex items-center gap-2 text-sm font-semibold text-codiq-text">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(event) => set({ enabled: event.target.checked })}
              className="h-5 w-5 accent-codiq-accent"
              data-testid="pickup-set-on"
            />
            {t("pickupSet.on")}
          </label>
          <PlaceFields draft={draft} set={set} here={here} />
          <Button type="submit" disabled={busy} data-testid="pickup-set-save">
            {t("pickupSet.save")}
          </Button>
        </form>
      ) : null}
    </Card>
  );
}

const label = "block space-y-1.5 text-sm font-semibold text-codiq-text-secondary";

function PlaceFields({ draft, set, here }: Fields) {
  return (
    <>
      <label className={label}>
        {t("pickupSet.address")}
        <TextField
          value={draft.addressLine}
          onChange={(event) => set({ addressLine: event.target.value })}
          maxLength={200}
          placeholder={t("pickupSet.addressHint")}
          data-testid="pickup-set-address"
        />
      </label>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-codiq-text-secondary">
          {t("pickupSet.place")}
        </legend>
        <div className="flex flex-wrap items-end gap-2">
          {(["latitude", "longitude"] as const).map((side) => (
            <TextField
              key={side}
              value={draft[side]}
              onChange={(event) => set({ [side]: event.target.value })}
              inputMode="decimal"
              dir="ltr"
              aria-label={t(`pickupSet.${side}`)}
              placeholder={t(`pickupSet.${side}`)}
              className="w-36"
              data-testid={`pickup-set-${side}`}
            />
          ))}
          <Button type="button" variant="outline" onClick={here}>
            <Crosshair className="h-4 w-4" /> {t("pickupSet.here")}
          </Button>
        </div>
        <p className="text-xs text-codiq-text-muted">{t("pickupSet.hereHint")}</p>
      </fieldset>
    </>
  );
}
