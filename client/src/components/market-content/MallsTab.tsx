/** «محتوى السوق» — malls, and the stores in each. */
import { useCallback, useEffect, useState } from "react";
import {
  FinderField,
  FoundList,
  PickedList,
  SavedRow,
  SaveRow,
} from "@/components/platform-market-content-parts";
import { Card } from "@/components/ui/card";
import { askDelete } from "@/components/ui/confirm-dialog";
import { TextField } from "@/components/ui/field";
import { dashboardCall as call } from "@/lib/dashboard-api";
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

const EMPTY_MALL = { slug: "", name: "", description: "", isActive: true };

export function MallsTab({ report }: { report: Report }) {
  const [rows, setRows] = useState<MallRow[] | null>(null);
  const [draft, setDraft] = useState<typeof EMPTY_MALL & { id?: string }>(EMPTY_MALL);
  const [stores, setStores] = useState<{ slug: string; name: string }[]>([]);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ slug: string; name: string }[]>([]);
  const load = useCallback(
    () =>
      call<{ malls: MallRow[] }>("/api/platform/market/malls")
        .then((body) => setRows(body.malls))
        .catch((error: Error) => report.fail(error.message)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    void load();
  }, [load]);
  const search = () => {
    if (query.trim())
      call<{ stores: { slug: string; name: string }[] }>(
        `/api/market/stores?q=${encodeURIComponent(query.trim())}&limit=10`
      )
        .then((body) => setFound(body.stores))
        .catch(() => setFound([]));
  };
  const save = async () => {
    try {
      const saved = await call<{ mall: MallRow }>(
        draft.id ? `/api/platform/market/malls/${draft.id}` : "/api/platform/market/malls",
        {
          method: draft.id ? "PUT" : "POST",
          body: JSON.stringify({
            slug: draft.slug.trim(),
            name: draft.name,
            description: draft.description.trim() || null,
            sortOrder: 0,
            isActive: draft.isActive,
          }),
        }
      );
      await call(`/api/platform/market/malls/${saved.mall.id}/stores`, {
        method: "PUT",
        body: JSON.stringify({ storeSlugs: stores.map((store) => store.slug) }),
      });
      report.ok("حُفظ المول.");
      setDraft(EMPTY_MALL);
      setStores([]);
      await load();
    } catch (error) {
      report.fail((error as Error).message);
    }
  };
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
          disabled={!draft.name.trim() || !draft.slug.trim()}
          onSave={() => void save()}
          onCancel={() => {
            setDraft(EMPTY_MALL);
            setStores([]);
          }}
        />
      </Card>
      <ul className="space-y-2">
        {rows?.map((row) => (
          <SavedRow
            key={row.id}
            title={row.name}
            detail={
              <>
                {row.stores.length} متجر
                {row.stores.some((store) => !store.listed)
                  ? ` · ${row.stores.filter((store) => !store.listed).length} خارج السوق لا تظهر`
                  : ""}
              </>
            }
            onEdit={() => {
              setDraft({
                id: row.id,
                slug: row.slug,
                name: row.name,
                description: row.description ?? "",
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
