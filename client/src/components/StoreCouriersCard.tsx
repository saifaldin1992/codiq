/**
 * Ideas study ج-10 — the store's own couriers on the delivery settings screen: a name, a phone
 * and the governorates each covers. Orders keep the courier's name as text, so removing one
 * never rewrites a parcel he already carried (modules/store-couriers).
 */
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { GOVERNORATES } from "@shared/geo/governorates";
import { notifyDone } from "@/lib/notify";
import { Notice } from "@/components/ui/notice";

type Courier = { id: string; name: string; phone: string | null; governorates: string[] };
type Draft = { id: string | null; name: string; phone: string; governorates: string[] };

const EMPTY: Draft = { id: null, name: "", phone: "", governorates: [] };
const governorateName = (key: string) => GOVERNORATES.find((row) => row.key === key)?.ar ?? key;

function useCouriers(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/settings/couriers`;
  const [couriers, setCouriers] = useState<Courier[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const reload = useCallback(
    () =>
      dashboardApi<{ couriers: Courier[] }>(url)
        .then((answer) => setCouriers(answer.couriers))
        .catch(() => setCouriers(null)),
    [url]
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  const act = async (target: string, init: RequestInit, done: string) => {
    setFailure(null);
    try {
      await dashboardApi(target, init);
      notifyDone(done);
      await reload();
      return true;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("couriers.failed"));
      return false;
    }
  };
  const save = (draft: Draft) =>
    act(
      draft.id ? `${url}/${draft.id}` : url,
      {
        method: draft.id ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          phone: draft.phone.trim() || null,
          governorates: draft.governorates,
        }),
      },
      t(draft.id ? "couriers.updated" : "couriers.added")
    );
  const remove = (id: string) => act(`${url}/${id}`, { method: "DELETE" }, t("couriers.removed"));
  return { couriers, failure, save, remove };
}

export function StoreCouriersCard({ storeSlug }: { storeSlug: string }) {
  const { couriers, failure, save, remove } = useCouriers(storeSlug);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  if (!couriers) return null;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await save(draft)) setDraft(EMPTY);
  }
  return (
    <section
      data-testid="store-couriers-card"
      className="mt-6 rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9"
    >
      <h2 className="mb-1 text-xl font-bold text-codiq-text">{t("couriers.title")}</h2>
      <p className="mb-5 text-sm leading-6 text-codiq-text-muted">{t("couriers.body")}</p>
      <CourierList
        couriers={couriers}
        onEdit={(row) => setDraft({ ...row, phone: row.phone ?? "" })}
        onRemove={(id) => void remove(id)}
      />
      <CourierForm draft={draft} setDraft={setDraft} onSubmit={submit} />
      {failure ? (
        <Notice tone="danger" className="mt-3">{failure}</Notice>
      ) : null}
    </section>
  );
}

function CourierList({
  couriers,
  onEdit,
  onRemove,
}: {
  couriers: Courier[];
  onEdit: (row: Courier) => void;
  onRemove: (id: string) => void;
}) {
  if (!couriers.length)
    return <p className="mb-4 text-sm text-codiq-text-muted">{t("couriers.empty")}</p>;
  return (
    <ul className="mb-5 space-y-2">
      {couriers.map((row) => (
        <li
          key={row.id}
          data-testid="courier-row"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-codiq-border bg-codiq-canvas px-4 py-3 text-sm"
        >
          <div className="min-w-0">
            <p className="font-bold text-codiq-text">{row.name}</p>
            <p className="mt-0.5 text-xs text-codiq-text-muted">
              {row.phone ? <bdi dir="ltr">{row.phone}</bdi> : null}
              {row.phone ? " · " : null}
              {row.governorates.length
                ? row.governorates.map(governorateName).join(t("couriers.separator"))
                : t("couriers.anywhere")}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => onEdit(row)}>
              {t("couriers.edit")}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => onRemove(row.id)}>
              {t("couriers.remove")}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function CourierForm({
  draft,
  setDraft,
  onSubmit,
}: {
  draft: Draft;
  setDraft: (draft: Draft) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  const field =
    "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2.5 text-sm text-codiq-text outline-none focus:border-codiq-accent";
  return (
    <form onSubmit={onSubmit} className="space-y-3" data-testid="courier-form">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-bold text-codiq-text-muted">
          {t("couriers.name")}
          <input
            required
            maxLength={120}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            className={`mt-1.5 ${field}`}
          />
        </label>
        <label className="block text-xs font-bold text-codiq-text-muted">
          {t("couriers.phone")}
          <input
            dir="ltr"
            inputMode="tel"
            maxLength={30}
            value={draft.phone}
            onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
            placeholder="07XXXXXXXXX"
            className={`mt-1.5 ${field}`}
          />
        </label>
      </div>
      <GovernoratePicker
        chosen={draft.governorates}
        onChange={(governorates) => setDraft({ ...draft, governorates })}
      />
      <div className="flex gap-2">
        <Button type="submit" data-testid="courier-save" className="rounded-xl">
          {t(draft.id ? "couriers.update" : "couriers.add")}
        </Button>
        {draft.id ? (
          <Button type="button" variant="ghost" onClick={() => setDraft(EMPTY)}>
            {t("couriers.cancel")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function GovernoratePicker({
  chosen,
  onChange,
}: {
  chosen: string[];
  onChange: (governorates: string[]) => void;
}) {
  const toggle = (key: string) =>
    onChange(chosen.includes(key) ? chosen.filter((value) => value !== key) : [...chosen, key]);
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-bold text-codiq-text-muted">
        {t("couriers.governorates")}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {GOVERNORATES.map((row) => (
          <label
            key={row.key}
            className="flex items-center gap-1.5 rounded-full bg-codiq-neutral-soft px-3 py-1.5 text-xs font-bold text-codiq-text-secondary"
          >
            <input
              type="checkbox"
              data-testid={`courier-gov-${row.key}`}
              checked={chosen.includes(row.key)}
              onChange={() => toggle(row.key)}
              className="h-3.5 w-3.5 accent-codiq-accent"
            />
            {row.ar}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
