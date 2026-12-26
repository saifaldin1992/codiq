/**
 * Ideas study ك-9 — one product picker for every screen that chooses products: search by name or
 * SKU, narrow to a category, tick several, see «N محدّد», and put the chosen ones in order (drag,
 * or the arrows for a keyboard). Nothing is saved until «تمّ»; closing the window drops the edit.
 */
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, GripVertical, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { SelectField } from "@/components/ui/field";
import { type Category, type PickedProduct, useCandidates } from "./use-candidates";

function ChosenList(props: {
  chosen: PickedProduct[];
  setChosen: (next: PickedProduct[]) => void;
}) {
  const { chosen, setChosen } = props;
  const [dragged, setDragged] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    const next = [...chosen];
    const [taken] = next.splice(from, 1);
    if (to >= 0) next.splice(to, 0, taken);
    setChosen(next);
  };
  if (!chosen.length)
    return <p className="text-xs text-codiq-text-muted">{t("picker.noneChosen")}</p>;
  return (
    <ol className="space-y-1" data-testid="picker-chosen">
      {chosen.map((item, index) => (
        <li
          key={item.id}
          draggable
          onDragStart={() => setDragged(index)}
          onDragOver={(event) => event.preventDefault()}
          onDrop={() => dragged !== null && dragged !== index && move(dragged, index)}
          data-testid="picker-chosen-item"
          className="flex items-center gap-1.5 rounded-xl bg-codiq-surface-sunken px-2 py-1.5 text-sm"
        >
          <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-codiq-text-muted" />
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("picker.up")}
            disabled={!index}
            onClick={() => move(index, index - 1)}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("picker.down")}
            disabled={index === chosen.length - 1}
            onClick={() => move(index, index + 1)}
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("picker.remove")}
            onClick={() => move(index, -1)}
          >
            <X className="h-4 w-4" />
          </Button>
        </li>
      ))}
    </ol>
  );
}

function Candidates(props: {
  found: PickedProduct[];
  why: string | null;
  chosen: PickedProduct[];
  toggle: (item: PickedProduct) => void;
}) {
  const { why } = props;
  if (!props.found.length)
    return why ? (
      <Notice tone="danger">{why}</Notice>
    ) : (
      <p className="text-xs text-codiq-text-muted">{t("picker.noMatch")}</p>
    );
  return (
    <ul className="max-h-64 space-y-0.5 overflow-y-auto">
      {props.found.map((item) => {
        const on = props.chosen.some((entry) => entry.id === item.id);
        return (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={on}
              data-testid="picker-candidate"
              onClick={() => props.toggle(item)}
              className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-right text-sm hover:bg-codiq-surface-sunken aria-pressed:bg-codiq-accent-soft"
            >
              <span
                className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${on ? "border-codiq-accent bg-codiq-accent text-codiq-on-fill" : "border-codiq-border-strong"}`}
              >
                {on ? <Check className="h-3 w-3" /> : null}
              </span>
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              {item.sku ? (
                <span className="text-[11px] text-codiq-text-muted" dir="ltr">
                  {item.sku}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Filters(props: {
  query: string;
  setQuery: (value: string) => void;
  categoryId: string;
  setCategoryId: (value: string) => void;
  categories: Category[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <label className="relative min-w-48 flex-1">
        <Search className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-codiq-text-muted" />
        <Input
          aria-label={t("picker.search")}
          placeholder={t("picker.search")}
          data-testid="picker-search"
          value={props.query}
          onChange={(event) => props.setQuery(event.target.value)}
          className="pr-9"
        />
      </label>
      <SelectField
        className="w-auto"
        aria-label={t("picker.category")}
        data-testid="picker-category"
        value={props.categoryId}
        onChange={(event) => props.setCategoryId(event.target.value)}
      >
        <option value="">{t("picker.allCategories")}</option>
        {props.categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

function Foot(props: { tooMany: boolean; close: () => void; done: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <Button variant="ghost" onClick={props.close}>
        {t("picker.cancel")}
      </Button>
      <Button
        data-testid="picker-done"
        disabled={props.tooMany}
        onClick={() => {
          props.done();
          props.close();
        }}
      >
        {t("picker.done")}
      </Button>
    </div>
  );
}

export function ProductPickerDialog(props: {
  storeSlug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: PickedProduct[];
  onDone: (chosen: PickedProduct[]) => void;
  /** ق-536: how many may be chosen; none is no limit here. */
  max?: number;
}) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [chosen, setChosen] = useState<PickedProduct[]>([]);
  const { found, why, categories, more } = useCandidates(props, query, categoryId);
  useEffect(() => {
    if (props.open) setChosen(props.initial);
  }, [props.open, props.initial]);
  const toggle = (item: PickedProduct) =>
    setChosen((current) =>
      current.some((entry) => entry.id === item.id)
        ? current.filter((entry) => entry.id !== item.id)
        : [...current, item]
    );
  const tooMany = props.max !== undefined && chosen.length > props.max;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        data-testid="product-picker"
      >
        <DialogHeader>
          <DialogTitle>{t("picker.title")}</DialogTitle>
          <DialogDescription>{t("picker.hint")}</DialogDescription>
        </DialogHeader>
        <Filters
          query={query}
          setQuery={setQuery}
          categoryId={categoryId}
          setCategoryId={setCategoryId}
          categories={categories}
        />
        <Candidates found={found} why={why} chosen={chosen} toggle={toggle} />
        {more ? (
          <Button variant="ghost" size="sm" data-testid="picker-more" onClick={more}>
            {t("picker.more")}
          </Button>
        ) : null}
        <p className="text-sm font-bold text-codiq-text" data-testid="picker-count">
          {t("picker.count", { count: chosen.length })}
        </p>
        {tooMany ? (
          <Notice tone="warning">{t("picker.tooMany", { max: num(props.max ?? 0) })}</Notice>
        ) : null}
        <ChosenList chosen={chosen} setChosen={setChosen} />
        <Foot
          tooMany={tooMany}
          close={() => props.onOpenChange(false)}
          done={() => props.onDone(chosen)}
        />
      </DialogContent>
    </Dialog>
  );
}
