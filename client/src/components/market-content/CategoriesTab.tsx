/** «محتوى السوق» — the category tree. */
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { dashboardCall as call } from "@/lib/dashboard-api";
import { useAct } from "@/hooks/useAct";
import { moved, type Report } from "./kit";
import { OrderArrows } from "./order-arrows";

type CategoryRow = {
  id: number;
  slug: string;
  nameAr: string;
  parentId: number | null;
  sortOrder: number;
  isActive: boolean;
};

export function CategoriesTab({ report }: { report: Report }) {
  const [rows, setRows] = useState<CategoryRow[] | null>(null);
  const [draft, setDraft] = useState({ slug: "", name: "", parentId: "" });
  const load = useCallback(
    () =>
      call<{ categories: CategoryRow[] }>("/api/platform/market/categories")
        .then((body) => setRows(body.categories))
        .catch((error: Error) => report.fail(error.message)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    void load();
  }, [load]);
  const roots = rows?.filter((row) => row.parentId === null) ?? [];
  const under = (root: CategoryRow) => rows?.filter((row) => row.parentId === root.id) ?? [];
  const { busy, act } = useAct(report.fail);
  /** Among those that stand with it: the main ones, or the ones under the same main one. */
  const move = (among: CategoryRow[], at: number, by: number) =>
    void act(async () => {
      await call("/api/platform/market/categories/order", {
        method: "PUT",
        body: JSON.stringify({ ids: moved(among, at, by).map((row) => row.id) }),
      });
      report.ok(t("marketContent.ordered"));
      await load();
    });
  const update = (row: CategoryRow, change: Partial<CategoryRow>) => {
    const next = { ...row, ...change };
    void call(`/api/platform/market/categories/${row.id}`, {
      method: "PUT",
      body: JSON.stringify({
        name: next.nameAr,
        parentId: next.parentId,
        sortOrder: next.sortOrder,
        isActive: next.isActive,
      }),
    })
      .then(() => {
        report.ok("حُدّثت الفئة.");
        return load();
      })
      .catch((error: Error) => report.fail(error.message));
  };
  const create = () =>
    void call("/api/platform/market/categories", {
      method: "POST",
      body: JSON.stringify({
        slug: draft.slug.trim(),
        name: draft.name.trim(),
        parentId: draft.parentId ? Number(draft.parentId) : null,
        sortOrder: 100,
      }),
    })
      .then(() => {
        report.ok("أُضيفت الفئة.");
        setDraft({ slug: "", name: "", parentId: "" });
        return load();
      })
      .catch((error: Error) => report.fail(error.message));
  return (
    <div className="space-y-4" data-testid="market-content-categories">
      <Card as="section" className="space-y-3">
        <p className="text-base font-bold text-codiq-text">فئة جديدة</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <TextField
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            placeholder="الاسم"
          />
          <TextField
            value={draft.slug}
            onChange={(event) => setDraft({ ...draft, slug: event.target.value.toLowerCase() })}
            placeholder="الرابط: pets"
            dir="ltr"
          />
          <SelectField
            aria-label={t("fieldName.parentCategory")}
            value={draft.parentId}
            onChange={(event) => setDraft({ ...draft, parentId: event.target.value })}
          >
            <option value="">فئة رئيسيّة</option>
            {roots.map((root) => (
              <option key={root.id} value={root.id}>
                تحت: {root.nameAr}
              </option>
            ))}
          </SelectField>
        </div>
        <Button onClick={create} disabled={!draft.name.trim() || !draft.slug.trim()}>
          إضافة
        </Button>
      </Card>
      <ul className="space-y-2">
        {roots.map((root, at) => (
          <Card as="li" look="sm line" key={root.id} className="space-y-1">
            <CategoryLine row={root} onChange={update}>
              <OrderArrows
                at={at}
                of={roots.length}
                busy={busy}
                onMove={(by) => move(roots, at, by)}
              />
            </CategoryLine>
            <ul className="space-y-1 pr-6">
              {under(root).map((child, place, all) => (
                <li key={child.id}>
                  <CategoryLine row={child} onChange={update}>
                    <OrderArrows
                      at={place}
                      of={all.length}
                      busy={busy}
                      onMove={(by) => move(all, place, by)}
                    />
                  </CategoryLine>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </ul>
    </div>
  );
}

function CategoryLine({
  row,
  onChange,
  children,
}: {
  row: CategoryRow;
  onChange: (row: CategoryRow, change: Partial<CategoryRow>) => void;
  children: ReactNode;
}) {
  const [name, setName] = useState(row.nameAr);
  return (
    <div
      className="flex flex-wrap items-center gap-2 text-sm"
      data-testid={`market-category-${row.slug}`}
    >
      <TextField
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => {
          if (name.trim() && name !== row.nameAr) onChange(row, { nameAr: name.trim() });
        }}
        className="w-56"
        aria-label="اسم الفئة"
      />
      <span className="text-xs text-codiq-text-muted" dir="ltr">
        /{row.slug}
      </span>
      <label className="flex items-center gap-1 text-xs">
        <input
          type="checkbox"
          checked={row.isActive}
          onChange={(event) => onChange(row, { isActive: event.target.checked })}
        />{" "}
        ظاهرة
      </label>
      {children}
    </div>
  );
}
