/**
 * Ideas study ك-3 — «المنتجات ← العلامات التجاريّة»: the store's brands, each with how many of
 * its products it holds. Add, rename, delete; deleting a brand keeps its products, without a
 * brand. Products are put under a brand from their own card in «جميع المنتجات».
 */
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  addBrand,
  fetchBrands,
  removeBrand,
  renameBrand,
  storeApiBase,
  type StoreBrand,
} from "@/lib/store-brands";
import { notifyDone } from "@/lib/notify";

const INPUT =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3.5 py-2.5 text-sm text-codiq-text outline-none focus:border-codiq-accent";
const failed = (error: unknown) => (error instanceof Error ? error.message : t("brands.failed"));

/** The list, its error line, and `act`: every change runs once, notifies, and reloads. */
function useStoreBrands(storeBase: string) {
  const [brands, setBrands] = useState<StoreBrand[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setBrands(await fetchBrands(storeBase));
    } catch (error) {
      setFailure(failed(error));
    }
  }, [storeBase]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const act = async (change: () => Promise<unknown>, done: string) => {
    setFailure(null);
    try {
      await change();
      notifyDone(done);
      await reload();
      return true;
    } catch (error) {
      setFailure(failed(error));
      return false;
    }
  };
  return { brands, failure, act };
}

export function StoreBrandsManager({ storeSlug }: { storeSlug: string }) {
  const storeBase = storeApiBase(storeSlug);
  const { brands, failure, act } = useStoreBrands(storeBase);
  return (
    <section
      data-testid="store-brands"
      className="space-y-4 rounded-[26px] border border-codiq-border bg-codiq-surface p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent">
          <BadgeCheck className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-black text-codiq-text">{t("brands.title")}</h2>
          <p className="mt-1 text-xs leading-5 text-codiq-text-muted">{t("brands.intro")}</p>
        </div>
      </div>
      <NewBrand onAdd={(name) => act(() => addBrand(storeBase, name), t("brands.added"))} />
      {failure ? (
        <p role="alert" className="text-sm font-bold text-codiq-danger">
          {failure}
        </p>
      ) : null}
      {brands && !brands.length ? (
        <p className="text-sm text-codiq-text-muted">{t("brands.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {(brands ?? []).map((brand) => (
          <BrandLine
            key={brand.id}
            brand={brand}
            onRename={(name) =>
              act(() => renameBrand(storeBase, brand.id, name), t("brands.renamed"))
            }
            onDelete={() => act(() => removeBrand(storeBase, brand.id), t("brands.deleted"))}
          />
        ))}
      </ul>
    </section>
  );
}

function NewBrand({ onAdd }: { onAdd: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        if (await onAdd(name.trim())) setName("");
        setBusy(false);
      }}
    >
      <input
        data-testid="brand-name"
        aria-label={t("brands.name")}
        placeholder={t("brands.name")}
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className={INPUT}
      />
      <Button type="submit" disabled={busy} data-testid="brand-add" className="shrink-0 rounded-xl">
        <Plus className="ml-1 h-4 w-4" />
        {t("brands.add")}
      </Button>
    </form>
  );
}

type LineProps = {
  brand: StoreBrand;
  onRename: (name: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
};

function BrandLine({ brand, onRename, onDelete }: LineProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  if (draft !== null)
    return (
      <li className="flex flex-wrap items-center gap-2 py-3">
        <input
          aria-label={t("brands.name")}
          maxLength={60}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className={`${INPUT} min-w-0 flex-1`}
        />
        <Button
          size="sm"
          className="rounded-xl"
          disabled={!draft.trim()}
          onClick={async () => (await onRename(draft.trim())) && setDraft(null)}
        >
          {t("brands.save")}
        </Button>
        <Button size="sm" variant="ghost" className="rounded-xl" onClick={() => setDraft(null)}>
          {t("brands.cancel")}
        </Button>
      </li>
    );
  return (
    <li data-testid={`brand-row-${brand.name}`} className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-codiq-text">{brand.name}</p>
        <p className="text-xs text-codiq-text-muted">
          {t("brands.count", { count: brand.productCount })}
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="rounded-xl"
        aria-label={t("brands.rename")}
        onClick={() => setDraft(brand.name)}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        size="sm"
        variant="outline"
        data-testid="brand-delete"
        className="rounded-xl text-codiq-danger"
        onClick={async () => (confirming ? void (await onDelete()) : setConfirming(true))}
      >
        <Trash2 className="ml-1 h-3.5 w-3.5" />
        {confirming ? t("brands.confirmDelete") : t("brands.delete")}
      </Button>
    </li>
  );
}
