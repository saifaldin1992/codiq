/** «محتوى السوق» — malls, and the stores in each. */
import { useState } from "react";
import {
  FinderField,
  FoundList,
  PickedList,
  SavedRow,
  SaveRow,
} from "@/components/platform-market-content-parts";
import { PlaceFields } from "./place-fields";
import { Card } from "@/components/ui/card";
import { askDelete } from "@/components/ui/confirm-dialog";
import { TextField } from "@/components/ui/field";
import { NotRead } from "@/components/ui/not-read";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { dashboardCall as call } from "@/lib/dashboard-api";
import { requireWhole } from "@/lib/whole-number";
import { removeRow, type Report } from "./kit";

type MallRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  stores: { slug: string; name: string; listed: boolean }[];
};

const EMPTY_MALL = { slug: "", name: "", description: "", sortOrder: "0", isActive: true };

export function MallsTab({ report }: { report: Report }) {
  const read = usePanelRead<MallRow[]>("/api/platform/market/malls", "malls");
  const { view: rows, reload: load } = read;
  const { busy, act } = useAct(report.fail);
  const [draft, setDraft] = useState<typeof EMPTY_MALL & { id?: string }>(EMPTY_MALL);
  const [stores, setStores] = useState<{ slug: string; name: string }[]>([]);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ slug: string; name: string }[]>([]);
  const search = () => {
    if (query.trim())
      call<{ stores: { slug: string; name: string }[] }>(
        `/api/market/stores?q=${encodeURIComponent(query.trim())}&limit=10`
      )
        .then((body) => setFound(body.stores))
        .catch((error: Error) => report.fail(error.message));
  };
  /** The mall and its stores are one act: both are saved, or neither. */
  const save = () =>
    act(async () => {
      await call(
        draft.id ? `/api/platform/market/malls/${draft.id}` : "/api/platform/market/malls",
        {
          method: draft.id ? "PUT" : "POST",
          body: JSON.stringify({
            slug: draft.slug.trim(),
            name: draft.name,
            description: draft.description.trim() || null,
            sortOrder: requireWhole(draft.sortOrder, t("marketContent.order")),
            isActive: draft.isActive,
            storeSlugs: stores.map((store) => store.slug),
          }),
        }
      );
      report.ok("حُفظ المول.");
      setDraft(EMPTY_MALL);
      setStores([]);
      await load();
    });
  return (
    <div className="space-y-4" data-testid="market-content-malls">
      <Card as="section" className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            placeholder="اسم المول"
            data-testid="mall-name"
          />
          <TextField
            value={draft.slug}
            onChange={(event) => setDraft({ ...draft, slug: event.target.value.toLowerCase() })}
            placeholder="الرابط: electronics-mall"
            dir="ltr"
            disabled={Boolean(draft.id)}
            data-testid="mall-slug"
          />
          <TextField
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            placeholder="وصف (اختياريّ)"
            className="sm:col-span-2"
          />
          <PlaceFields
            sortOrder={draft.sortOrder}
            isActive={draft.isActive}
            onChange={(change) => setDraft({ ...draft, ...change })}
            testPrefix="mall"
          />
        </div>
        <FinderField
          value={query}
          onChange={setQuery}
          onSearch={search}
          placeholder="ابحث عن متجر في السوق لإضافته"
        />
        <FoundList
          found={found}
          keyOf={(store) => store.slug}
          nameOf={(store) => store.name}
          onPick={(store) =>
            setStores(
              stores.some((other) => other.slug === store.slug) ? stores : [...stores, store]
            )
          }
        />
        <PickedList picked={stores} keyOf={(store) => store.slug} onChange={setStores} />
        <SaveRow
          editing={Boolean(draft.id)}
          disabled={busy || !draft.name.trim() || !draft.slug.trim()}
          onSave={() => void save()}
          onCancel={() => {
            setDraft(EMPTY_MALL);
            setStores([]);
          }}
          testId="mall-save"
        />
      </Card>
      {read.unread ? <NotRead why={read.unread} onRetry={() => void load()} /> : null}
      <ul className="space-y-2">
        {rows?.map((row) => (
          <SavedRow
            key={row.id}
            title={row.name}
            detail={
              <>
                {t("marketContent.stores", { n: row.stores.length })}
                {row.stores.some((store) => !store.listed)
                  ? ` · ${t("marketContent.unlisted", {
                      n: row.stores.filter((store) => !store.listed).length,
                    })}`
                  : ""}
                {row.isActive ? "" : ` · ${t("marketContent.hidden")}`}
              </>
            }
            onEdit={() => {
              setDraft({
                id: row.id,
                slug: row.slug,
                name: row.name,
                description: row.description ?? "",
                sortOrder: String(row.sortOrder),
                isActive: row.isActive,
              });
              setStores(row.stores.map(({ slug, name }) => ({ slug, name })));
            }}
            onDelete={async () => {
              if (await askDelete("حذف المول؟"))
                void removeRow(`malls/${row.id}`, "حُذف.", report, load);
            }}
          />
        ))}
      </ul>
    </div>
  );
}
