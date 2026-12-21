/**
 * Ideas study م-4 — «المنتجات ← الحزم»: the store's bundles, each with its price against its
 * products' total, the saving, and the link to share in an ad. A bundle with a product taken off
 * sale stays on the list, marked, and is not shown to shoppers until it is fixed.
 */
import { useState } from "react";
import { Boxes, Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  bundlePagePath,
  fetchBundles,
  removeBundle,
  saveBundle,
  type BundleDraft,
  type StoreBundle,
} from "@/lib/bundles";
import { numberFormat as money } from "@/lib/locale";
import { copyAndNotify } from "@/lib/notify";
import { BundleEditor } from "./bundle-editor";
import { useStoreList } from "./use-store-list";

function BundlesHeader({ onNew }: { onNew: (() => void) | null }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
        <Boxes className="h-5 w-5" />
      </span>
      <div className="flex-1">
        <h2 className="font-black text-codiq-text">{t("bundles.title")}</h2>
        <p className="mt-1 text-xs leading-5 text-codiq-text-muted">{t("bundles.intro")}</p>
      </div>
      {onNew ? (
        <Button data-testid="bundle-new" className="rounded-xl" onClick={onNew}>
          <Plus className="ml-1 h-4 w-4" />
          {t("bundles.new")}
        </Button>
      ) : null}
    </div>
  );
}

export function StoreBundlesManager({ storeSlug }: { storeSlug: string }) {
  const {
    rows: bundles,
    failure,
    act,
  } = useStoreList(storeSlug, fetchBundles, t("bundles.failed"));
  // null: no form open; "new": a new bundle; otherwise the bundle being edited.
  const [editing, setEditing] = useState<StoreBundle | "new" | null>(null);
  const save = async (draft: BundleDraft) => {
    const id = editing && editing !== "new" ? editing.id : null;
    const done = await act(() => saveBundle(storeSlug, id, draft), t("bundles.saved"));
    if (done) setEditing(null);
    return done;
  };
  return (
    <section
      data-testid="store-bundles"
      className="space-y-4 rounded-[26px] border border-codiq-border bg-codiq-surface p-5 sm:p-6"
    >
      <BundlesHeader onNew={editing === null ? () => setEditing("new") : null} />
      {failure ? (
        <p role="alert" className="text-sm font-bold text-codiq-danger">
          {failure}
        </p>
      ) : null}
      {editing !== null ? (
        <BundleEditor
          key={editing === "new" ? "new" : editing.id}
          storeSlug={storeSlug}
          bundle={editing === "new" ? null : editing}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      ) : null}
      {bundles && !bundles.length ? (
        <p className="text-sm text-codiq-text-muted">{t("bundles.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {(bundles ?? []).map((bundle) => (
          <BundleLine
            key={bundle.id}
            storeSlug={storeSlug}
            bundle={bundle}
            onEdit={() => setEditing(bundle)}
            onDelete={() => act(() => removeBundle(storeSlug, bundle.id), t("bundles.deleted"))}
          />
        ))}
      </ul>
    </section>
  );
}

type LineProps = {
  storeSlug: string;
  bundle: StoreBundle;
  onEdit: () => void;
  onDelete: () => Promise<boolean>;
};

function BundleStatus({ bundle }: { bundle: StoreBundle }) {
  if (bundle.items.some((item) => !item.onSale))
    return <p className="text-xs font-bold text-codiq-danger">{t("bundles.unavailable")}</p>;
  if (!bundle.isActive)
    return <p className="text-xs font-bold text-codiq-text-muted">{t("bundles.hidden")}</p>;
  return null;
}

function BundleLine({ storeSlug, bundle, onEdit, onDelete }: LineProps) {
  const [confirming, setConfirming] = useState(false);
  const link = `${window.location.origin}${bundlePagePath(storeSlug, bundle.id)}`;
  return (
    <li
      data-testid={`bundle-row-${bundle.name}`}
      className="flex flex-wrap items-center gap-3 py-3"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-codiq-text">{bundle.name}</p>
        <p className="text-xs text-codiq-text-muted tabular-nums">
          {t("bundles.priceLine", {
            price: money.format(bundle.priceIqd),
            total: money.format(bundle.listTotalIqd),
          })}
          {bundle.savingIqd > 0
            ? ` · ${t("bundles.saving", { saving: money.format(bundle.savingIqd) })}`
            : ""}
        </p>
        <BundleStatus bundle={bundle} />
      </div>
      <Button
        size="sm"
        variant="outline"
        className="rounded-xl"
        data-testid="bundle-copy-link"
        onClick={() => void copyAndNotify(link)}
      >
        <Link2 className="ml-1 h-3.5 w-3.5" />
        {t("bundles.copyLink")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="rounded-xl"
        aria-label={t("bundles.edit")}
        onClick={onEdit}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        size="sm"
        variant="outline"
        data-testid="bundle-delete"
        className="rounded-xl text-codiq-danger"
        onClick={async () => (confirming ? void (await onDelete()) : setConfirming(true))}
      >
        <Trash2 className="ml-1 h-3.5 w-3.5" />
        {confirming ? t("bundles.confirmDelete") : t("bundles.delete")}
      </Button>
    </li>
  );
}
