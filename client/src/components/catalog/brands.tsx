/**
 * Ideas study ك-3 — «المنتجات ← العلامات التجاريّة»: the store's brands, each with how many of
 * its products it holds. Add, rename, delete; deleting a brand keeps its products, without a
 * brand. Products are put under a brand from their own card in «جميع المنتجات».
 */
import { useState, type ReactNode } from "react";
import { BadgeCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  addBrand,
  fetchBrands,
  linkPlatformBrand,
  removeBrand,
  renameBrand,
  storeApiBase,
  type StoreBrand,
} from "@/lib/store-brands";
import { Notice } from "@/components/ui/notice";
import { useStoreList } from "./use-store-list";
import { BrandAgency } from "./brand-agency";
import { BrandMarketLink } from "./brand-market-link";
import { IconTile } from "@/components/ui/icon-tile";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
export function StoreBrandsManager({ storeSlug }: { storeSlug: string }) {
  const storeBase = storeApiBase(storeSlug);
  const list = useStoreList(storeBase, fetchBrands, t("brands.failed"));
  const { rows: brands, failure, act } = list;
  return (
    <Card as="section" look="lg line" data-testid="store-brands" className="space-y-4">
      <div className="flex items-start gap-3">
        <IconTile icon={BadgeCheck} />
        <div>
          <h2 className="font-black text-codiq-text">{t("brands.title")}</h2>
          <p className="mt-1 text-xs leading-5 text-codiq-text-muted">{t("brands.intro")}</p>
        </div>
      </div>
      <NewBrand onAdd={(name) => act(() => addBrand(storeBase, name), t("brands.added"))} />
      <Notice tone="danger">{failure}</Notice>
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
            market={
              <BrandMarketLink
                brand={brand}
                storeBase={storeBase}
                link={(id, done) => act(() => linkPlatformBrand(storeBase, brand.id, id), done)}
              />
            }
          >
            <BrandAgency brand={brand} storeBase={storeBase} onSent={() => void list.reload()} />
          </BrandLine>
        ))}
      </ul>
    </Card>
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
      <TextField
        data-testid="brand-name"
        aria-label={t("brands.name")}
        placeholder={t("brands.name")}
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Button type="submit" disabled={busy} data-testid="brand-add" className="shrink-0">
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
  market: ReactNode;
  /** Under the whole row, as wide as it: a form there needs the room. */
  children: ReactNode;
};

function BrandLine({ brand, onRename, onDelete, market, children }: LineProps) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null)
    return (
      <li className="flex flex-wrap items-center gap-2 py-3">
        <TextField
          aria-label={t("brands.name")}
          maxLength={60}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-w-0 flex-1"
        />
        <Button
          size="sm"
          disabled={!draft.trim()}
          onClick={async () => (await onRename(draft.trim())) && setDraft(null)}
        >
          {t("brands.save")}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
          {t("brands.cancel")}
        </Button>
      </li>
    );
  return (
    <li data-testid={`brand-row-${brand.name}`} className="py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-codiq-text">{brand.name}</p>
          <p className="text-xs text-codiq-text-muted">
            {t("brands.count", { count: brand.productCount })}
          </p>
          {market}
        </div>
        <Button
          size="sm"
          variant="outline"
          aria-label={t("brands.rename")}
          onClick={() => setDraft(brand.name)}
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          data-testid="brand-delete"
          className="text-codiq-danger"
          onClick={async () => (await askFirst("brand", brand.name)) && void onDelete()}
        >
          <Trash2 className="ml-1 h-3.5 w-3.5" />
          {t("brands.delete")}
        </Button>
      </div>
      {children}
    </li>
  );
}
