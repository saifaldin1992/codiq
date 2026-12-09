/**
 * The merchant's catalog — categories. Split verbatim from ProductCatalogManager.tsx (review
 * batch 7, ت-٥);
 * ProductCatalogManager.tsx re-exports what it always exported.
 */
import { CornerDownLeft, FolderTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useCallback, useEffect, useMemo } from "react";
// PG-2: `window.confirm` could not state a single consequence, could not carry
// a «تراجع», and could not answer a 409 without throwing the merchant back to
// square one. The shared sheet does all three (plan §4).
import {
  type DeleteTarget,
  type SoftDeleteResponse,
  UndoBar,
  DeleteConfirmSheet,
} from "@/components/DeleteConfirmSheet";
import { type Category, api, Input } from "./shared";

// ---------- Nested category tree helpers (approved 2026-08-26) ----------
const CATEGORY_MAX_DEPTH = 3;

function categoryChildrenMap(categories: Category[]) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const children = new Map<string | null, Category[]>();
  for (const category of categories) {
    const parentId =
      category.parentCategoryId && byId.has(category.parentCategoryId)
        ? category.parentCategoryId
        : null;
    children.set(parentId, [...(children.get(parentId) ?? []), category]);
  }
  return children;
}

function categoryDepth(categories: Category[], categoryId: string) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  let depth = 1;
  let current = byId.get(categoryId);
  while (
    current?.parentCategoryId &&
    byId.has(current.parentCategoryId) &&
    depth <= CATEGORY_MAX_DEPTH
  ) {
    depth += 1;
    current = byId.get(current.parentCategoryId);
  }
  return depth;
}

function categoryDescendantIds(categories: Category[], categoryId: string) {
  const children = categoryChildrenMap(categories);
  const ids = new Set<string>();
  const walk = (id: string) => {
    for (const child of children.get(id) ?? []) {
      if (!ids.has(child.id)) {
        ids.add(child.id);
        walk(child.id);
      }
    }
  };
  walk(categoryId);
  return ids;
}

function categorySubtreeHeight(categories: Category[], categoryId: string): number {
  const children = categoryChildrenMap(categories);
  const walk = (id: string): number =>
    1 + Math.max(0, ...(children.get(id) ?? []).map((child) => walk(child.id)));
  return walk(categoryId);
}

/** Flat depth-first list of the tree, each entry annotated with its depth (1-based). */
function flattenCategoryTree(categories: Category[]) {
  const children = categoryChildrenMap(categories);
  const rows: Array<{ category: Category; depth: number }> = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const category of children.get(parentId) ?? []) {
      rows.push({ category, depth });
      if (depth < CATEGORY_MAX_DEPTH) walk(category.id, depth + 1);
    }
  };
  walk(null, 1);
  return rows;
}

function ParentCategorySelect({
  label,
  categories,
  value,
  excludeIds,
  movingSubtreeHeight,
  onChange,
}: {
  label: string;
  categories: Category[];
  value: string;
  excludeIds?: Set<string>;
  movingSubtreeHeight?: number;
  onChange: (value: string) => void;
}) {
  const height = movingSubtreeHeight ?? 1;
  const options = flattenCategoryTree(categories).filter(
    ({ category, depth }) => !excludeIds?.has(category.id) && depth + height <= CATEGORY_MAX_DEPTH
  );
  return (
    <label className="block text-right">
      <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-secondary)]">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3.5 py-2.5 text-sm text-[var(--codiq-text)]"
      >
        <option value="">تصنيف رئيسي (بلا أب)</option>
        {options.map(({ category, depth }) => (
          <option
            key={category.id}
            value={category.id}
          >{`${" ".repeat(depth - 1)}${depth > 1 ? "└ " : ""}${category.name}`}</option>
        ))}
      </select>
    </label>
  );
}

function CategoryTreeRow({
  category,
  depth,
  childCount,
  busy,
  onRemove,
}: {
  category: Category;
  depth: number;
  childCount: number;
  busy: boolean;
  onRemove: (category: Category) => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--codiq-border)] px-4 py-3"
      style={{ marginRight: (depth - 1) * 24 }}
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-[#354761]">
        {depth > 1 ? (
          <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[#9DACC2]" />
        ) : (
          <FolderTree className="h-3.5 w-3.5 shrink-0 text-[var(--codiq-text-muted)]" />
        )}
        {category.name}
        <span className="text-xs font-normal text-[var(--codiq-text-muted)]">
          {category._count?.products ?? 0} منتج{childCount ? ` · ${childCount} فرع` : ""}
        </span>
      </span>
      <Button
        disabled={busy || (category._count?.products ?? 0) > 0 || childCount > 0}
        type="button"
        variant="ghost"
        size="sm"
        className="text-[#B34B43]"
        onClick={() => onRemove(category)}
      >
        إزالة
      </Button>
    </div>
  );
}

export function CategoryManager({ storeSlug }: { storeSlug?: string }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [newName, setNewName] = useState("");
  const [newParentId, setNewParentId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [renamed, setRenamed] = useState("");
  const [editedParentId, setEditedParentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [undo, setUndo] = useState<{ result: SoftDeleteResponse; label: string } | null>(null);
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/catalog/categories`
    : null;
  const refresh = useCallback(async () => {
    if (!base) return;
    try {
      const data = await api<{ categories: Category[] }>(base);
      setCategories(data.categories);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تحميل التصنيفات.");
    }
  }, [base]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const selected = categories.find((category) => category.id === selectedId);
  const tree = useMemo(() => flattenCategoryTree(categories), [categories]);
  const childCounts = useMemo(() => {
    const children = categoryChildrenMap(categories);
    return new Map(
      categories.map((category) => [category.id, (children.get(category.id) ?? []).length])
    );
  }, [categories]);
  const editExcluded = useMemo(() => {
    if (!selectedId) return new Set<string>();
    const excluded = categoryDescendantIds(categories, selectedId);
    excluded.add(selectedId);
    return excluded;
  }, [categories, selectedId]);
  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!base || !newName.trim()) return;
    setBusy(true);
    try {
      await api(base, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: newName, parentCategoryId: newParentId || null }),
      });
      setNewName("");
      setNewParentId("");
      await refresh();
      setMessage("تم إنشاء التصنيف.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر إنشاء التصنيف.");
    } finally {
      setBusy(false);
    }
  }
  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!base || !selectedId || !renamed.trim()) return;
    setBusy(true);
    try {
      await api(`${base}/${selectedId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: renamed, parentCategoryId: editedParentId || null }),
      });
      await refresh();
      setMessage("تم حفظ تعديلات التصنيف.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تعديل التصنيف.");
    } finally {
      setBusy(false);
    }
  }
  function askRemove(category: Category) {
    setUndo(null);
    setMessage(null);
    setDeleteTarget({ entityType: "product_category", id: category.id, label: category.name });
  }
  if (!storeSlug)
    return (
      <div className="rounded-[24px] border border-[var(--codiq-danger-border)] bg-[var(--codiq-danger-soft)] p-6 text-sm text-[var(--codiq-danger-hover)]">
        يلزم اختيار متجر صريح قبل إدارة التصنيفات.
      </div>
    );
  return (
    <div className="space-y-5" dir="rtl">
      {message ? (
        <div className="rounded-2xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-canvas)] px-4 py-3 text-sm text-[#35577F]">
          {message}
        </div>
      ) : null}
      {undo ? (
        <UndoBar
          result={undo.result}
          label={undo.label}
          storeSlug={storeSlug}
          onUndone={() => {
            setUndo(null);
            void refresh();
            setMessage("أُعيد التصنيف إلى متجرك.");
          }}
          onDismiss={() => setUndo(null)}
        />
      ) : null}
      {deleteTarget ? (
        <DeleteConfirmSheet
          storeSlug={storeSlug}
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={(result) => {
            if (selectedId === deleteTarget.id) {
              setSelectedId("");
              setRenamed("");
              setEditedParentId("");
            }
            setUndo({ result, label: deleteTarget.label });
            void refresh();
          }}
        />
      ) : null}
      <div className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={create} className="rounded-[26px] bg-[var(--codiq-surface)] p-6 shadow-sm">
          <h2 className="font-bold text-[var(--codiq-text)]">تصنيف جديد</h2>
          <p className="mt-1 text-xs leading-6 text-[var(--codiq-text-muted)]">
            يبقى الاسم فريدًا داخل المتجر الحالي فقط، ويمكن وضع التصنيف تحت تصنيف أب حتى ثلاثة
            مستويات.
          </p>
          <div className="mt-5 space-y-4">
            <Input
              required
              label="اسم التصنيف"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
            />
            <ParentCategorySelect
              label="التصنيف الأب"
              categories={categories}
              value={newParentId}
              onChange={setNewParentId}
            />
          </div>
          <Button
            disabled={busy}
            type="submit"
            className="mt-4 rounded-xl bg-[var(--codiq-accent)]"
          >
            إضافة التصنيف
          </Button>
        </form>
        <form
          onSubmit={saveEdit}
          className="rounded-[26px] bg-[var(--codiq-surface)] p-6 shadow-sm"
        >
          <h2 className="font-bold text-[var(--codiq-text)]">تعديل تصنيف</h2>
          <div className="mt-5 space-y-4">
            <label className="block text-right">
              <span className="mb-1.5 block text-xs font-bold text-[var(--codiq-text-secondary)]">
                التصنيف
              </span>
              <select
                data-testid="category-edit-select"
                value={selectedId}
                onChange={(event) => {
                  const id = event.target.value;
                  setSelectedId(id);
                  const picked = categories.find((category) => category.id === id);
                  setRenamed(picked?.name ?? "");
                  setEditedParentId(picked?.parentCategoryId ?? "");
                }}
                className="w-full rounded-xl border border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-3.5 py-2.5 text-sm"
              >
                <option value="">اختر تصنيفًا</option>
                {tree.map(({ category, depth }) => (
                  <option
                    key={category.id}
                    value={category.id}
                  >{`${" ".repeat(depth - 1)}${depth > 1 ? "└ " : ""}${category.name}`}</option>
                ))}
              </select>
            </label>
            <Input
              required
              label="الاسم الجديد"
              value={renamed}
              disabled={!selected}
              onChange={(event) => setRenamed(event.target.value)}
            />
            <ParentCategorySelect
              label="التصنيف الأب"
              categories={categories}
              value={editedParentId}
              excludeIds={editExcluded}
              movingSubtreeHeight={selectedId ? categorySubtreeHeight(categories, selectedId) : 1}
              onChange={setEditedParentId}
            />
          </div>
          <Button
            disabled={busy || !selectedId}
            type="submit"
            className="mt-4 rounded-xl bg-[var(--codiq-accent)]"
          >
            حفظ التعديلات
          </Button>
        </form>
      </div>
      <section className="rounded-[26px] bg-[var(--codiq-surface)] p-6 shadow-sm">
        <h2 className="font-bold text-[var(--codiq-text)]">شجرة تصنيفات المتجر</h2>
        <p className="mt-1 text-xs leading-6 text-[var(--codiq-text-muted)]">
          التصنيفات الفرعية تظهر بإزاحة تحت تصنيفها الأب. لا يمكن حذف تصنيف له فروع أو منتجات.
        </p>
        <div className="mt-4 space-y-2">
          {tree.map(({ category, depth }) => (
            <CategoryTreeRow
              key={category.id}
              category={category}
              depth={depth}
              childCount={childCounts.get(category.id) ?? 0}
              busy={busy}
              onRemove={askRemove}
            />
          ))}
          {!categories.length ? (
            <p className="text-sm text-[var(--codiq-text-muted)]">لا توجد تصنيفات بعد.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
