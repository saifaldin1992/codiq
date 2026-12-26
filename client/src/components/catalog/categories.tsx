/**
 * The merchant's catalog — categories. Split verbatim from ProductCatalogManager.tsx (review
 * batch 7, ت-٥);
 * ProductCatalogManager.tsx re-exports what it always exported.
 */
import { Button } from "@/components/ui/button";
import { useState, useMemo } from "react";
// PG-2: `window.confirm` could not state a single consequence, could not carry
// a «تراجع», and could not answer a 409 without throwing the merchant back to
// square one. The shared sheet does all three (plan §4).
import { DeletionFlow, refusal, type Said, SaidLine, useDeletion } from "@/components/DeletionFlow";
import { usePanelRead } from "@/hooks/usePanelRead";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { CategoryTree } from "./category-tree";
import { type Category, api, Input } from "./shared";
import { SelectField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { flattenCategoryTree } from "@/lib/category-tree";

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
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
        {label}
      </span>
      <SelectField value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">تصنيف رئيسي (بلا أب)</option>
        {options.map(({ category, depth }) => (
          <option
            key={category.id}
            value={category.id}
          >{`${" ".repeat(depth - 1)}${depth > 1 ? "└ " : ""}${category.name}`}</option>
        ))}
      </SelectField>
    </label>
  );
}

export function CategoryManager({ storeSlug }: { storeSlug: string }) {
  const [newName, setNewName] = useState("");
  const [newParentId, setNewParentId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [renamed, setRenamed] = useState("");
  const [editedParentId, setEditedParentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Said>(null);
  const deletion = useDeletion();
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/catalog/categories`;
  const read = usePanelRead<Category[]>(base, "categories");
  const { setView: setCategories, reload: refresh } = read;
  const categories = useMemo(() => read.view ?? [], [read.view]);
  const selected = categories.find((category) => category.id === selectedId);
  const tree = useMemo(() => flattenCategoryTree(categories), [categories]);
  const editExcluded = useMemo(() => {
    if (!selectedId) return new Set<string>();
    const excluded = categoryDescendantIds(categories, selectedId);
    excluded.add(selectedId);
    return excluded;
  }, [categories, selectedId]);
  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!newName.trim()) return;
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
      setMessage(refusal(error, "تعذر إنشاء التصنيف."));
    } finally {
      setBusy(false);
    }
  }
  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId || !renamed.trim()) return;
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
      setMessage(refusal(error, "تعذر تعديل التصنيف."));
    } finally {
      setBusy(false);
    }
  }
  function askRemove(category: Category) {
    setMessage(null);
    deletion.ask({ entityType: "product_category", id: category.id, label: category.name });
  }
  if (read.unread) return <NotRead why={read.unread} onRetry={() => void refresh()} />;
  if (!read.view) return <LoadingLine />;
  return (
    <div className="space-y-5">
      <SaidLine>{message}</SaidLine>
      <DeletionFlow
        storeSlug={storeSlug}
        deletion={deletion}
        reload={refresh}
        say={setMessage}
        restored="أُعيد التصنيف إلى متجرك."
        onDeleted={(id) => {
          if (selectedId !== id) return;
          setSelectedId("");
          setRenamed("");
          setEditedParentId("");
        }}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card as="form" look="xl" onSubmit={create}>
          <h2 className="font-bold text-codiq-text">تصنيف جديد</h2>
          <p className="mt-1 text-xs leading-6 text-codiq-text-muted">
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
            className="mt-4 bg-codiq-accent"
          >
            إضافة التصنيف
          </Button>
        </Card>
        <Card as="form" look="xl" onSubmit={saveEdit}>
          <h2 className="font-bold text-codiq-text">تعديل تصنيف</h2>
          <div className="mt-5 space-y-4">
            <label className="block text-right">
              <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
                التصنيف
              </span>
              <SelectField
                data-testid="category-edit-select"
                value={selectedId}
                onChange={(event) => {
                  const id = event.target.value;
                  setSelectedId(id);
                  const picked = categories.find((category) => category.id === id);
                  setRenamed(picked?.name ?? "");
                  setEditedParentId(picked?.parentCategoryId ?? "");
                }}
              >
                <option value="">اختر تصنيفًا</option>
                {tree.map(({ category, depth }) => (
                  <option
                    key={category.id}
                    value={category.id}
                  >{`${" ".repeat(depth - 1)}${depth > 1 ? "└ " : ""}${category.name}`}</option>
                ))}
              </SelectField>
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
            className="mt-4 bg-codiq-accent"
          >
            حفظ التعديلات
          </Button>
        </Card>
      </div>
      <CategoryTree
        {...{ storeSlug, categories, setCategories, reload: refresh, onRemove: askRemove }}
      />
    </div>
  );
}
