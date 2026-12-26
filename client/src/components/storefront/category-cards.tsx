/** The front page's categories, each with the picture its merchant gave it (ق-535). */
import { ArrowLeft, FolderTree } from "lucide-react";
import { Link } from "wouter";
import type { TreeNode } from "@/lib/category-tree";
import type { StorefrontCategory } from "@shared/storefront/category";

type Node = TreeNode<StorefrontCategory>;
const NAMED = 3;

function Face({ imageUrl }: { imageUrl?: string | null }) {
  return imageUrl ? (
    <img
      src={imageUrl}
      alt=""
      loading="lazy"
      className="h-14 w-14 shrink-0 rounded-xl object-cover"
    />
  ) : (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--storefront-accent-soft)] text-codiq-accent-on-soft">
      <FolderTree className="h-4 w-4" />
    </span>
  );
}

function Branches({ nodes }: { nodes: Node[] }) {
  if (!nodes.length) return null;
  const names = nodes.slice(0, NAMED).map((child) => child.category.name);
  return (
    <span className="block text-[11px] text-[var(--storefront-muted)]">
      {names.join(" · ")}
      {nodes.length > NAMED ? " …" : ""}
    </span>
  );
}

export function CategoryCards({ slug, nodes }: { slug: string; nodes: Node[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {nodes.map(({ category, children }) => (
        <li key={category.id}>
          <Link
            href={`/store/${slug}/categories/${category.id}`}
            className="flex h-full items-center justify-between gap-3 rounded-[20px] border border-[var(--storefront-border)] bg-[var(--storefront-surface)] px-4 py-4 transition hover:border-[var(--storefront-accent)] hover:shadow-sm"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Face imageUrl={category.imageUrl} />
              <span>
                <span className="block text-sm font-bold text-[var(--storefront-text)]">
                  {category.name}
                </span>
                <Branches nodes={children} />
              </span>
            </span>
            <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--storefront-muted)]" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
