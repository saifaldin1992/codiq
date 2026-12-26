/**
 * The catalog page's two rows of chips: the current category's children (ق-203), and — ideas
 * study ك-3 — the store's brands, one tap narrowing the list to a brand. The brand row loads
 * itself and stays hidden while the store has no brand with something on sale.
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { t } from "@/i18n";
import type { TreeNode } from "@/lib/category-tree";
import { storefrontApi } from "@/lib/storefront-api";
import type { StoreBrandTag } from "@shared/storefront/store-brand";
import { ShownAgency } from "./shown-agency";

const CHIP =
  "inline-flex items-center rounded-full border px-3.5 py-1.5 text-sm font-bold transition-colors";
const CHIP_IDLE =
  "border-[var(--storefront-border)] bg-[var(--storefront-surface)] text-[var(--storefront-text)] hover:border-[var(--storefront-accent)] hover:text-[var(--storefront-accent)]";
const CHIP_ON =
  "border-[var(--storefront-accent)] bg-[var(--storefront-accent)] text-codiq-on-fill";

export function SubcategoryChips({
  storeSlug,
  nodes,
}: {
  storeSlug: string;
  nodes: TreeNode<{ id: string; name: string; imageUrl?: string | null }>[];
}) {
  if (!nodes.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label={t("storefront.subcategories")}>
      {nodes.map((node) => (
        <li key={node.category.id}>
          <Link
            href={`/store/${storeSlug}/categories/${node.category.id}`}
            className={`${CHIP} ${CHIP_IDLE}`}
          >
            {node.category.imageUrl ? (
              <img
                src={node.category.imageUrl}
                alt=""
                loading="lazy"
                className="-ms-2 me-2 h-7 w-7 rounded-full object-cover"
              />
            ) : null}
            {node.category.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function BrandChips({
  storeSlug,
  selected,
  onSelect,
}: {
  storeSlug: string;
  selected: string;
  onSelect: (brandId: string) => void;
}) {
  const [brands, setBrands] = useState<StoreBrandTag[]>([]);
  useEffect(() => {
    let live = true;
    storefrontApi
      .brands(storeSlug)
      .then((answer) => live && setBrands(answer.brands))
      .catch(() => live && setBrands([]));
    return () => {
      live = false;
    };
  }, [storeSlug]);
  if (!brands.length) return null;
  const chip = (brandId: string, label: string) => (
    <li key={brandId || "all"}>
      <button
        type="button"
        aria-pressed={selected === brandId}
        data-testid={brandId ? `brand-chip-${brandId}` : "brand-chip-all"}
        onClick={() => onSelect(brandId)}
        className={`${CHIP} ${selected === brandId ? CHIP_ON : CHIP_IDLE}`}
      >
        {label}
      </button>
    </li>
  );
  return (
    <div>
      <ul className="flex flex-wrap gap-2" aria-label={t("brands.storefront.label")}>
        {chip("", t("brands.storefront.all"))}
        {brands.map((brand) => chip(brand.id, brand.name))}
      </ul>
      <ShownAgency agency={brands.find((brand) => brand.id === selected)?.agency} />
    </div>
  );
}
