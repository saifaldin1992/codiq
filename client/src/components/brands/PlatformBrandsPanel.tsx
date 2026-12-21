/**
 * Ideas study ك-3 — «علامات المنصّة», the owner's list of the market's brands: each with a name,
 * its address in the market (/brand/<slug>), a logo, and how many store brands are linked to it.
 * Deleting one unlinks the stores; their products keep their own brand.
 */
import { useCallback, useEffect, useState } from "react";
import { ImageUp, Pencil, Tags, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { notifyDone } from "@/lib/notify";
import {
  addPlatformBrand,
  deletePlatformBrand,
  editPlatformBrand,
  fetchPlatformBrands,
  uploadBrandLogo,
  type BrandInput,
  type OwnerBrand,
} from "@/lib/platform-brands";

const INPUT =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm " +
  "text-codiq-text outline-none focus:border-codiq-accent";
const failed = (error: unknown) =>
  error instanceof Error ? error.message : t("platformBrands.failed");

function usePlatformBrands() {
  const [rows, setRows] = useState<OwnerBrand[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(async (cursor: string | null) => {
    try {
      const page = await fetchPlatformBrands(cursor);
      setRows((now) => [...(cursor ? (now ?? []) : []), ...page.brands]);
      setNext(page.nextCursor);
    } catch (error) {
      setFailure(failed(error));
    }
  }, []);
  useEffect(() => {
    void load(null);
  }, [load]);
  const act = async (change: () => Promise<unknown>, done: string) => {
    setFailure(null);
    try {
      await change();
      notifyDone(done);
      await load(null);
      return true;
    } catch (error) {
      setFailure(failed(error));
      return false;
    }
  };
  return { rows, next, failure, load, act };
}

type FormProps = {
  initial: BrandInput;
  label: string;
  onSubmit: (input: BrandInput) => Promise<boolean>;
  onCancel?: () => void;
};

function BrandForm({ initial, label, onSubmit, onCancel }: FormProps) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const ready = draft.name.trim() && draft.slug.trim();
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const input = { name: draft.name.trim(), slug: draft.slug.trim().toLowerCase() };
        if ((await onSubmit(input)) && !onCancel) setDraft({ name: "", slug: "" });
        setBusy(false);
      }}
    >
      <input
        data-testid="platform-brand-name"
        aria-label={t("platformBrands.name")}
        placeholder={t("platformBrands.name")}
        maxLength={60}
        value={draft.name}
        onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        className={INPUT}
      />
      <input
        data-testid="platform-brand-slug"
        aria-label={t("platformBrands.slug")}
        placeholder={t("platformBrands.slug")}
        maxLength={60}
        dir="ltr"
        value={draft.slug}
        onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
        className={INPUT}
      />
      <Button type="submit" disabled={busy || !ready} data-testid="platform-brand-submit">
        {label}
      </Button>
      {onCancel ? (
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("platformBrands.cancel")}
        </Button>
      ) : null}
    </form>
  );
}

type Act = ReturnType<typeof usePlatformBrands>["act"];

function BrandActions({ brand, act, edit }: { brand: OwnerBrand; act: Act; edit: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-codiq-border-strong px-3 py-1.5 text-xs font-bold text-codiq-text">
        <ImageUp className="h-3.5 w-3.5" />
        {t("platformBrands.logo")}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          data-testid={`platform-brand-logo-${brand.slug}`}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file)
              void act(() => uploadBrandLogo(brand.id, file), t("platformBrands.logoSaved"));
          }}
        />
      </label>
      <Button size="sm" variant="outline" className="rounded-xl" onClick={edit}>
        <Pencil className="ml-1 h-3.5 w-3.5" />
        {t("platformBrands.edit")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="rounded-xl text-codiq-danger"
        onClick={() =>
          confirming
            ? void act(() => deletePlatformBrand(brand.id), t("platformBrands.deleted"))
            : setConfirming(true)
        }
      >
        <Trash2 className="ml-1 h-3.5 w-3.5" />
        {confirming ? t("platformBrands.confirmDelete") : t("platformBrands.delete")}
      </Button>
    </div>
  );
}

function BrandRow({ brand, act }: { brand: OwnerBrand; act: Act }) {
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <li className="py-3">
        <BrandForm
          initial={{ name: brand.name, slug: brand.slug }}
          label={t("platformBrands.save")}
          onSubmit={async (input) => {
            const saved = await act(
              () => editPlatformBrand(brand.id, input),
              t("platformBrands.saved")
            );
            if (saved) setEditing(false);
            return saved;
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  return (
    <li
      data-testid={`platform-brand-${brand.slug}`}
      className="flex flex-wrap items-center gap-3 py-3"
    >
      {brand.logoUrl ? (
        <img
          loading="lazy"
          src={brand.logoUrl}
          alt=""
          className="h-12 w-12 rounded-xl border border-codiq-border object-contain"
        />
      ) : (
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <Tags className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-codiq-text">{brand.name}</p>
        <p className="text-xs text-codiq-text-muted" dir="ltr">
          /brand/{brand.slug}
        </p>
        <p className="text-xs text-codiq-text-muted">
          {t("platformBrands.linked", { count: brand.linkedStores })}
        </p>
      </div>
      <BrandActions brand={brand} act={act} edit={() => setEditing(true)} />
    </li>
  );
}

export function PlatformBrandsPanel() {
  const { rows, next, failure, load, act } = usePlatformBrands();
  return (
    <section
      data-testid="platform-brands"
      className="space-y-4 rounded-[26px] border border-codiq-border bg-codiq-surface p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <Tags className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-black text-codiq-text">{t("platformBrands.title")}</h2>
          <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
            {t("platformBrands.intro")}
          </p>
        </div>
      </div>
      <BrandForm
        initial={{ name: "", slug: "" }}
        label={t("platformBrands.add")}
        onSubmit={(input) => act(() => addPlatformBrand(input), t("platformBrands.added"))}
      />
      {failure ? (
        <p role="alert" className="text-sm font-bold text-codiq-danger">
          {failure}
        </p>
      ) : null}
      {rows && !rows.length ? (
        <p className="text-sm text-codiq-text-muted">{t("platformBrands.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {(rows ?? []).map((brand) => (
          <BrandRow key={brand.id} brand={brand} act={act} />
        ))}
      </ul>
      {next ? (
        <Button variant="outline" className="rounded-xl" onClick={() => void load(next)}>
          {t("platformBrands.more")}
        </Button>
      ) : null}
    </section>
  );
}
