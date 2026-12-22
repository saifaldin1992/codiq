/** «الفئات» — the market's tree: every main category with its sub-categories. */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ChevronLeft } from "lucide-react";
import { marketGet } from "../market-api";
import { LoadingLine } from "@/components/ui/loading-line";
import { Card } from "@/components/ui/card";

type CategoryNode = { id: number; slug: string; name: string; children: CategoryNode[] };

export function MarketCategoriesPage() {
  const [tree, setTree] = useState<CategoryNode[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    marketGet<{ categories: CategoryNode[] }>("/api/market/categories")
      .then((body) => setTree(body.categories))
      .catch((error: Error) => setFailure(error.message));
  }, []);

  return (
    <div className="space-y-4" data-testid="market-categories">
      <h1 className="text-xl font-black text-codiq-text">الفئات</h1>
      {failure ? (
        <p className="text-sm text-codiq-danger">تعذّر تحميل الفئات — {failure}</p>
      ) : null}
      {!tree && !failure ? (
        <LoadingLine className="text-center" />
      ) : null}
      <ul className="space-y-3">
        {tree?.map((root) => (
          <Card as="li" look="md" key={root.id}>
            <Link
              href={`/c/${root.slug}`}
              className="flex items-center justify-between text-sm font-black text-codiq-text"
              data-testid={`market-category-${root.slug}`}
            >
              {root.name}{" "}
              <span className="flex items-center gap-1 text-xs font-bold text-codiq-accent">
                تصفّح القسم <ChevronLeft className="h-4 w-4" />
              </span>
            </Link>
            {root.children.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {root.children.map((child) => (
                  <Link
                    key={child.id}
                    href={`/c/${child.slug}`}
                    className="rounded-full bg-codiq-surface-sunken px-3 py-1.5 text-xs font-semibold text-codiq-text-secondary"
                    data-testid={`market-category-${child.slug}`}
                  >
                    {child.name}
                  </Link>
                ))}
              </div>
            ) : null}
          </Card>
        ))}
      </ul>
    </div>
  );
}
