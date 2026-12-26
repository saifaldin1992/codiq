/** ق-534 — before a count: the whole store, or one category with its branches. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { flattenCategoryTree } from "@/lib/category-tree";

type Category = { id: string; name: string; parentCategoryId: string | null };
type Props = {
  base: string;
  busy: boolean;
  failure: string | null;
  onStart: (categoryId: string | null) => void;
};

export function Start({ base, busy, failure, onStart }: Props) {
  const { view, unread } = usePanelRead<Category[]>(`${base}/catalog/categories`, "categories");
  const [picked, setPicked] = useState("");
  return (
    <Card as="section" className="space-y-3">
      <label className="block space-y-1.5 text-sm font-bold text-codiq-text">
        <span>{t("shelf.what")}</span>
        <SelectField value={picked} onChange={(event) => setPicked(event.target.value)}>
          <option value="">{t("shelf.whole")}</option>
          {flattenCategoryTree(view ?? []).map(({ category, depth }) => (
            <option key={category.id} value={category.id}>
              {"— ".repeat(depth - 1) + category.name}
            </option>
          ))}
        </SelectField>
      </label>
      <Notice tone="danger">{failure ?? unread}</Notice>
      <Button type="button" disabled={busy} onClick={() => onStart(picked || null)}>
        {t("shelf.start")}
      </Button>
    </Card>
  );
}
