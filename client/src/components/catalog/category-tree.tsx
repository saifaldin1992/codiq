/** ق-535 — the store's categories as they stand in it: order, pictures, and which are hidden. */
import "@/i18n/for-category-look";
import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, ImageOff, ImagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askDelete } from "@/components/ui/confirm-dialog";
import { FileField } from "@/components/ui/file-field";
import { IconButton } from "@/components/ui/icon-button";
import { refusal, type Said, SaidLine } from "@/components/DeletionFlow";
import { t } from "@/i18n";
import { flattenCategoryTree } from "@/lib/category-tree";
import { dashboardFetch } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import { PICTURE_TYPES } from "@/lib/product-pictures";
import type { Category } from "./shared";
import { useArranging } from "./use-arranging";

const JSON_BODY = { "content-type": "application/json" };

type Acts = {
  busy: boolean;
  said: Said;
  arrange: (rows: Category[]) => Promise<void>;
  hide: (category: Category) => void;
  picture: (category: Category, file: File | null) => Promise<void>;
};

function useActs(slug: string, setRows: (rows: Category[]) => void, reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  async function act(url: string, init: RequestInit, done: string) {
    setBusy(true);
    setSaid(null);
    try {
      await dashboardFetch(url, init);
      setSaid(done);
    } catch (error) {
      setSaid(refusal(error, ""));
    }
    await reload();
    setBusy(false);
  }
  const acts: Acts = {
    busy,
    said,
    arrange: async (rows) => {
      setRows(rows);
      const categoryIds = flattenCategoryTree(rows).map(({ category }) => category.id);
      const body = JSON.stringify({ categoryIds });
      const url = `/api/merchant/stores/${slug}/catalog/categories/order`;
      await act(url, { method: "PUT", headers: JSON_BODY, body }, t("catLook.saved"));
    },
    hide: ({ id, hidden }) => {
      const body = JSON.stringify({ hidden: !hidden });
      const url = `/api/merchant/stores/${slug}/catalog/categories/${id}/hidden`;
      const done = t(hidden ? "catLook.isShown" : "catLook.isHidden");
      void act(url, { method: "PUT", headers: JSON_BODY, body }, done);
    },
    picture: async ({ id, name }, file) => {
      const url = `/api/merchant/stores/${slug}/catalog/categories/${id}/picture`;
      if (!file) {
        const sure = await askDelete(t("catLook.askPicture", { name }), t("catLook.yesPicture"));
        if (sure) await act(url, { method: "DELETE" }, t("catLook.removedPicture"));
        return;
      }
      const body = new FormData();
      body.set("image", file);
      await act(url, { method: "POST", body }, t("catLook.savedPicture"));
    },
  };
  return acts;
}

/** The picture, and the way to choose another. */
function Picture({ category, acts }: { category: Category; acts: Acts }) {
  const { name, imageUrl } = category;
  return (
    <label className="relative grid h-11 w-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-codiq-border-strong bg-codiq-surface-sunken focus-within:ring-2 focus-within:ring-codiq-accent">
      {imageUrl ? (
        <img src={imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <ImagePlus className="h-4 w-4 text-codiq-text-muted" />
      )}
      <FileField
        accept={PICTURE_TYPES}
        disabled={acts.busy}
        aria-label={t("catLook.picture", { name })}
        className="absolute inset-0 h-full opacity-0"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void acts.picture(category, file);
        }}
      />
    </label>
  );
}

type RowProps = {
  category: Category;
  depth: number;
  branches: number;
  /** Under a hidden one: it does not show either. */
  hiddenWith: boolean;
  acts: Acts;
  moves: ReturnType<typeof useArranging<Category>>;
  onRemove: (category: Category) => void;
};

function RowActs({ category, branches, acts, moves, onRemove }: RowProps) {
  const { id, name, hidden, imageUrl } = category;
  const step = (by: number) => ({
    disabled: acts.busy || !moves.canStep(id, by),
    onClick: () => moves.step(id, by),
  });
  return (
    <div className="ms-auto flex items-center gap-1">
      <IconButton icon={ArrowUp} label={t("catLook.up", { name })} {...step(-1)} />
      <IconButton icon={ArrowDown} label={t("catLook.down", { name })} {...step(1)} />
      <IconButton
        icon={hidden ? EyeOff : Eye}
        label={t(hidden ? "catLook.show" : "catLook.hide", { name })}
        disabled={acts.busy}
        onClick={() => acts.hide(category)}
      />
      {imageUrl ? (
        <IconButton
          icon={ImageOff}
          label={t("catLook.noPicture", { name })}
          disabled={acts.busy}
          onClick={() => void acts.picture(category, null)}
        />
      ) : null}
      <Button
        disabled={acts.busy || (category._count?.products ?? 0) > 0 || branches > 0}
        type="button"
        variant="ghost"
        size="sm"
        className="text-codiq-danger-hover"
        onClick={() => onRemove(category)}
      >
        {t("catLook.remove")}
      </Button>
    </div>
  );
}

function CategoryRow(props: RowProps) {
  const { category, depth, branches, hiddenWith, moves } = props;
  const { id, name, hidden } = category;
  const held = moves.dragged === id;
  return (
    <li
      data-category={id}
      data-testid={`category-${name}`}
      className={`flex flex-wrap items-center gap-2 rounded-xl border bg-codiq-surface px-2 py-2 ${held ? "border-codiq-accent shadow-md" : "border-codiq-border"}`}
      style={{ marginInlineStart: (depth - 1) * 20 }}
    >
      <IconButton
        icon={GripVertical}
        label={t("catLook.drag", { name })}
        className="cursor-grab touch-none text-codiq-text-muted"
        onPointerDown={(event) => {
          event.preventDefault();
          moves.grab(id);
        }}
      />
      <Picture category={category} acts={props.acts} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-codiq-text-secondary">
          {name}
          {hidden || hiddenWith ? (
            <Badge tone="warning">{t(hidden ? "catLook.hidden" : "catLook.hiddenWith")}</Badge>
          ) : null}
        </span>
        <span className="block text-xs text-codiq-text-muted">
          {t("catLook.products", { count: num(category._count?.products ?? 0) })}
          {branches ? ` · ${t("catLook.branches", { count: num(branches) })}` : null}
        </span>
      </span>
      <RowActs {...props} />
    </li>
  );
}

type Props = {
  storeSlug: string;
  categories: Category[];
  setCategories: (rows: Category[]) => void;
  reload: () => Promise<void>;
  onRemove: (category: Category) => void;
};

export function CategoryTree({ storeSlug, categories, setCategories, reload, onRemove }: Props) {
  const acts = useActs(encodeURIComponent(storeSlug), setCategories, reload);
  const moves = useArranging(categories, (rows) => void acts.arrange(rows));
  const byId = new Map(moves.rows.map((category) => [category.id, category]));
  const hiddenAbove = ({ parentCategoryId }: Category): boolean => {
    const parent = byId.get(parentCategoryId ?? "");
    return Boolean(parent && (parent.hidden || hiddenAbove(parent)));
  };
  return (
    <Card as="section" look="xl">
      <h2 className="font-bold text-codiq-text">{t("catLook.title")}</h2>
      <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{t("catLook.hint")}</p>
      <p className="text-xs leading-6 text-codiq-text-muted">{t("catLook.hiddenHint")}</p>
      <SaidLine className="mt-3">{acts.said}</SaidLine>
      <ul className="mt-4 space-y-2">
        {flattenCategoryTree(moves.rows).map(({ category, depth }) => (
          <CategoryRow
            key={category.id}
            {...{ category, depth, acts, moves, onRemove }}
            branches={moves.rows.filter((one) => one.parentCategoryId === category.id).length}
            hiddenWith={hiddenAbove(category)}
          />
        ))}
      </ul>
      {categories.length ? null : (
        <p className="text-sm text-codiq-text-muted">{t("catLook.none")}</p>
      )}
    </Card>
  );
}
