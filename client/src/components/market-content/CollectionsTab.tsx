/** «محتوى السوق» — collections and discount events, with the products picked for each. */
import { useState } from "react";
import {
  FinderField,
  FoundList,
  PickedList,
  SavedRow,
  SaveRow,
} from "@/components/platform-market-content-parts";
import { PlaceFields } from "./place-fields";
import { DateField } from "@/components/ui/date-field";
import { Card } from "@/components/ui/card";
import { askDelete } from "@/components/ui/confirm-dialog";
import { SelectField, TextField } from "@/components/ui/field";
import { NotRead } from "@/components/ui/not-read";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { fromBaghdadInput, toBaghdadInput } from "@/lib/baghdad-time";
import { dashboardCall as call } from "@/lib/dashboard-api";
import { dayTime } from "@/lib/locale";
import { requireWhole } from "@/lib/whole-number";
import { removeRow, type Report } from "./kit";

type CollectionRow = {
  id: string;
  slug: string;
  kind: string;
  title: string;
  subtitle: string | null;
  headlineDiscountPercent: number | null;
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  isActive: boolean;
  items: { productId: string; name: string; storeName: string }[];
};

type Found = { id: string; name: string; store: { name: string } };

function ProductPicker({ report, onPick }: { report: Report; onPick: (product: Found) => void }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const search = () => {
    if (query.trim().length >= 2)
      call<{ products: Found[] }>(
        `/api/market/products?q=${encodeURIComponent(query.trim())}&limit=10`
      )
        .then((body) => setFound(body.products))
        .catch((error: Error) => report.fail(error.message));
  };
  return (
    <div className="space-y-2">
      <FinderField
        value={query}
        onChange={setQuery}
        onSearch={search}
        placeholder="ابحث عن منتج في السوق لإضافته"
        testId="collection-product-search"
      />
      <FoundList
        found={found}
        keyOf={(product) => product.id}
        nameOf={(product) => `${product.name} · ${product.store.name}`}
        onPick={onPick}
        testPrefix="collection-pick"
      />
    </div>
  );
}

const EMPTY_COLLECTION = {
  slug: "",
  kind: "collection",
  title: "",
  subtitle: "",
  headline: "",
  startsAt: "",
  endsAt: "",
  sortOrder: "0",
  isActive: true,
};

export function CollectionsTab({ report }: { report: Report }) {
  const read = usePanelRead<CollectionRow[]>("/api/platform/market/collections", "collections");
  const { view: rows, reload: load } = read;
  const { busy, act } = useAct(report.fail);
  const [draft, setDraft] = useState<typeof EMPTY_COLLECTION & { id?: string }>(EMPTY_COLLECTION);
  const [items, setItems] = useState<{ productId: string; name: string }[]>([]);
  /** The collection and its products are one act: both are saved, or neither. */
  const save = () =>
    act(async () => {
      const body = JSON.stringify({
        slug: draft.slug.trim(),
        kind: draft.kind,
        title: draft.title,
        subtitle: draft.subtitle.trim() || null,
        headlineDiscountPercent: draft.headline ? Number(draft.headline) : null,
        startsAt: draft.startsAt ? fromBaghdadInput(draft.startsAt) : null,
        endsAt: draft.endsAt ? fromBaghdadInput(draft.endsAt) : null,
        sortOrder: requireWhole(draft.sortOrder, t("marketContent.order")),
        isActive: draft.isActive,
        productIds: items.map((item) => item.productId),
      });
      await call(
        draft.id
          ? `/api/platform/market/collections/${draft.id}`
          : "/api/platform/market/collections",
        { method: draft.id ? "PUT" : "POST", body }
      );
      report.ok("حُفظت المجموعة.");
      setDraft(EMPTY_COLLECTION);
      setItems([]);
      await load();
    });
  return (
    <div className="space-y-4" data-testid="market-content-collections">
      <Card as="section" className="space-y-3">
        <p className="text-base font-bold text-codiq-text">
          {draft.id ? "تعديل مجموعة" : "مجموعة أو خصم جديد"}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            placeholder="العنوان"
            data-testid="collection-title"
          />
          <TextField
            value={draft.slug}
            onChange={(event) => setDraft({ ...draft, slug: event.target.value.toLowerCase() })}
            placeholder="الرابط: summer-phones"
            dir="ltr"
            disabled={Boolean(draft.id)}
            data-testid="collection-slug"
          />
          <SelectField
            aria-label={t("fieldName.collectionKind")}
            value={draft.kind}
            onChange={(event) => setDraft({ ...draft, kind: event.target.value })}
          >
            <option value="collection">مجموعة مختارة</option>
            <option value="discount">حدث خصومات</option>
          </SelectField>
          <TextField
            value={draft.headline}
            onChange={(event) =>
              setDraft({ ...draft, headline: event.target.value.replace(/[^\d]/g, "") })
            }
            placeholder="«خصومات حتى» ٪ (اختياريّ)"
          />
          <TextField
            value={draft.subtitle}
            onChange={(event) => setDraft({ ...draft, subtitle: event.target.value })}
            placeholder="وصف قصير (اختياريّ)"
            className="sm:col-span-2"
          />
          <label className="space-y-1 text-xs">
            <span>يبدأ</span>
            <DateField
              type="datetime-local"
              value={draft.startsAt}
              onChange={(event) => setDraft({ ...draft, startsAt: event.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>ينتهي (يظهر عدّاد تنازليّ)</span>
            <DateField
              type="datetime-local"
              value={draft.endsAt}
              onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })}
            />
          </label>
          <PlaceFields
            sortOrder={draft.sortOrder}
            isActive={draft.isActive}
            onChange={(change) => setDraft({ ...draft, ...change })}
            testPrefix="collection"
          />
        </div>
        <ProductPicker
          report={report}
          onPick={(product) =>
            setItems(
              items.some((item) => item.productId === product.id)
                ? items
                : [...items, { productId: product.id, name: product.name }]
            )
          }
        />
        <PickedList
          picked={items}
          keyOf={(item) => item.productId}
          onChange={setItems}
          testId="collection-items"
        />
        <SaveRow
          editing={Boolean(draft.id)}
          disabled={busy || !draft.title.trim() || !draft.slug.trim()}
          onSave={() => void save()}
          onCancel={() => {
            setDraft(EMPTY_COLLECTION);
            setItems([]);
          }}
          testId="collection-save"
        />
      </Card>
      {read.unread ? <NotRead why={read.unread} onRetry={() => void load()} /> : null}
      <ul className="space-y-2">
        {rows?.map((row) => (
          <SavedRow
            key={row.id}
            title={
              <>
                {row.title}{" "}
                <span className="text-xs font-normal text-codiq-text-muted" dir="ltr">
                  /{row.slug}
                </span>
              </>
            }
            detail={
              <>
                {row.kind === "discount" ? "خصومات" : "مجموعة"} ·{" "}
                {t("marketContent.products", { n: row.items.length })}
                {row.endsAt ? ` · حتى ${dayTime(row.endsAt)}` : ""}
                {row.isActive ? "" : ` · ${t("marketContent.hidden")}`}
              </>
            }
            link={
              <a
                href={`/market/collection/${row.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="self-center text-xs font-bold text-codiq-accent"
              >
                عرض
              </a>
            }
            onEdit={() => {
              setDraft({
                id: row.id,
                slug: row.slug,
                kind: row.kind,
                title: row.title,
                subtitle: row.subtitle ?? "",
                headline: row.headlineDiscountPercent?.toString() ?? "",
                startsAt: toBaghdadInput(row.startsAt),
                endsAt: toBaghdadInput(row.endsAt),
                sortOrder: String(row.sortOrder),
                isActive: row.isActive,
              });
              setItems(row.items.map(({ productId, name }) => ({ productId, name })));
            }}
            onDelete={async () => {
              if (await askDelete("حذف المجموعة؟"))
                void removeRow(`collections/${row.id}`, "حُذفت.", report, load);
            }}
          />
        ))}
      </ul>
    </div>
  );
}
