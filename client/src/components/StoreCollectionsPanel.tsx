/**
 * Phase 33 (ق-271, ق-279) — the merchant's hand-picked collections: a title, an order of his
 * own products, on or off. Each active collection is a rail on his front page, placed by the
 * «مجموعاتي» block in «واجهة المتجر». The server checks every product is his.
 */
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, CircleAlert, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { ProductPickerDialog } from "@/components/catalog/product-picker";
import { t } from "@/i18n";

type Item = { id: string; name: string; isActive: boolean };
type Collection = {
  id: string;
  title: string;
  isActive: boolean;
  showInMenu: boolean; // م-7: also a campaign page linked from the store menu
  products: Item[];
};
type Call = (url: string, init?: RequestInit) => Promise<{ collection?: Collection } | null>;

const INTRO =
  "كلّ مجموعةٍ ظاهرة شريطٌ على واجهة متجرك بعنوانها وبالترتيب الذي تختاره، ومكانها في الصفحة يحدّده قسم «مجموعاتي» في «واجهة المتجر».";
const EMPTY = "لا مجموعات بعد. أنشئ أولاها، ثمّ اختر منتجاتها بالترتيب الذي تريده.";

/** Every URL below is written out in full under `${base}`, so the surface guard can see it. */
const request: Call = async (url, init = {}) => {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: init.body ? { "content-type": "application/json" } : undefined,
  });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? "تعذّر إتمام الطلب.");
  return body;
};

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p className="flex items-center gap-2 rounded-2xl bg-codiq-danger-soft px-4 py-3 text-sm font-semibold text-codiq-danger">
      <CircleAlert className="h-4 w-4 shrink-0" /> {text}
    </p>
  ) : null;
}

/** ك-9: the one product picker, opened on this collection's products in their order. */
function PickProducts(props: { storeSlug: string; chosen: Item[]; save: (items: Item[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" data-testid="collection-pick" onClick={() => setOpen(true)}>
        <Plus className="ml-1 h-4 w-4" /> {t("picker.open")}
      </Button>
      <ProductPickerDialog
        storeSlug={props.storeSlug}
        open={open}
        onOpenChange={setOpen}
        initial={props.chosen}
        onDone={props.save}
      />
    </>
  );
}

/** م-7: the collection as a page of its own, linked from the storefront menu when switched on. */
function CampaignControls(props: {
  collection: Collection;
  storeSlug: string;
  patch: (body: object) => void;
}) {
  const { collection, patch } = props;
  return (
    <>
      <Button
        variant={collection.showInMenu ? "secondary" : "outline"}
        aria-pressed={collection.showInMenu}
        data-testid="collection-menu"
        onClick={() => patch({ showInMenu: !collection.showInMenu })}
      >
        {collection.showInMenu ? t("campaign.inMenu") : t("campaign.notInMenu")}
      </Button>
      <a
        href={`/store/${props.storeSlug}/collections/${collection.id}`}
        target="_blank"
        rel="noreferrer"
        data-testid="collection-page-link"
        className="text-sm font-bold text-codiq-accent hover:underline"
      >
        {t("campaign.open")}
      </a>
    </>
  );
}

function ItemRow(props: { item: Item; index: number; count: number; move: (to: number) => void }) {
  const { item, index, count, move } = props;
  return (
    <li className="flex items-center gap-2 rounded-xl bg-codiq-surface-sunken px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 truncate">
        {item.name}
        {item.isActive ? "" : " · مخفيّ، لا يظهر للزبون"}
      </span>
      <Button
        variant="ghost"
        size="sm"
        aria-label="أعلى"
        disabled={!index}
        onClick={() => move(index - 1)}
      >
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label="أسفل"
        disabled={index === count - 1}
        onClick={() => move(index + 1)}
      >
        <ArrowDown className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="sm" aria-label="إزالة من المجموعة" onClick={() => move(-1)}>
        <X className="h-4 w-4" />
      </Button>
    </li>
  );
}

function CollectionHeader(props: {
  collection: Collection;
  patch: (body: object) => void;
  remove: () => void;
}) {
  const { collection, patch, remove } = props;
  const [title, setTitle] = useState(collection.title);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        aria-label="اسم المجموعة"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onBlur={() => title.trim() !== collection.title && patch({ title })}
        className="min-w-0 flex-1 font-bold"
      />
      <Button variant="outline" onClick={() => patch({ isActive: !collection.isActive })}>
        {collection.isActive ? "إخفاء من الواجهة" : "إظهار في الواجهة"}
      </Button>
      <Button
        variant="ghost"
        className="text-codiq-danger"
        onClick={async () => {
          const question = `حذف «${collection.title}»؟ تبقى منتجاتها.`;
          if (await askConfirm(question, { confirmLabel: "حذف", destructive: true })) remove();
        }}
      >
        حذف
      </Button>
    </div>
  );
}

function CollectionCard(props: {
  collection: Collection;
  base: string;
  storeSlug: string;
  onChanged: Changed;
}) {
  const { collection, base, onChanged } = props;
  const run = (url: string, init: RequestInit) =>
    request(url, init).then(
      () => onChanged(),
      (failure: Error) => onChanged(failure.message)
    );
  const one = `${base}/collections/${collection.id}`;
  const patch = (body: object) => void run(one, { method: "PATCH", body: JSON.stringify(body) });
  const save = (items: Item[]) =>
    run(`${base}/collections/${collection.id}/products`, {
      method: "PUT",
      body: JSON.stringify({ productIds: items.map((item) => item.id) }),
    });
  const move = (from: number, to: number) => {
    const next = [...collection.products];
    const [taken] = next.splice(from, 1);
    if (to >= 0) next.splice(to, 0, taken);
    void save(next);
  };
  return (
    <li
      data-testid="store-collection"
      className="space-y-3 rounded-[22px] bg-codiq-surface p-5 shadow-sm"
    >
      <CollectionHeader
        collection={collection}
        patch={patch}
        remove={() => void run(one, { method: "DELETE" })}
      />
      <ol className="space-y-1.5">
        {collection.products.map((item, index) => (
          <ItemRow
            key={item.id}
            item={item}
            index={index}
            count={collection.products.length}
            move={(to) => move(index, to)}
          />
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <PickProducts
          storeSlug={props.storeSlug}
          chosen={collection.products}
          save={(items) => void save(items)}
        />
        <CampaignControls collection={collection} storeSlug={props.storeSlug} patch={patch} />
      </div>
    </li>
  );
}

type Changed = (failure?: string) => void;

function NewCollection({ base, onChanged }: { base: string; onChanged: Changed }) {
  const [title, setTitle] = useState("");
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    request(`${base}/collections`, { method: "POST", body: JSON.stringify({ title }) }).then(
      () => {
        setTitle("");
        onChanged();
      },
      (failure: Error) => onChanged(failure.message)
    );
  };
  return (
    <form onSubmit={submit} data-testid="store-collection-add" className="flex gap-2">
      <Input
        aria-label="اسم مجموعة جديدة"
        placeholder="مثلاً: عروض العيد"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        required
      />
      <Button type="submit">
        <Plus className="ml-1 h-4 w-4" /> مجموعة جديدة
      </Button>
    </form>
  );
}

export function StoreCollectionsPanel({ storeSlug = "" }: { storeSlug?: string }) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}`;
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const body = (await request(`${base}/collections`)) as unknown as {
        collections: Collection[];
      };
      setCollections(body.collections);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);
  const changed: Changed = (failure) => {
    setError(failure ?? null);
    void load();
  };
  return (
    <div className="max-w-[860px] space-y-5">
      <p className="text-sm leading-7 text-codiq-text-secondary">{INTRO}</p>
      <NewCollection base={base} onChanged={changed} />
      <ErrorLine text={error} />
      {collections && !collections.length ? (
        <p className="text-sm text-codiq-text-muted">{EMPTY}</p>
      ) : null}
      <ul className="space-y-4">
        {collections?.map((collection) => (
          <CollectionCard
            key={`${collection.id}:${collection.title}`}
            collection={collection}
            base={base}
            storeSlug={storeSlug}
            onChanged={changed}
          />
        ))}
      </ul>
    </div>
  );
}
