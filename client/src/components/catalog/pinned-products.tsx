/** ق-536 — the products the merchant puts at the front of his store: up to ten, in his order. */
import "@/i18n/for-pinned";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { refusal, type Said, SaidLine } from "@/components/DeletionFlow";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import { movedItem, type PickedItem, PickedRow } from "./picked-row";
import { ProductPickerDialog } from "./product-picker";

/** The server's own ceiling (services/pinned-products.ts). */
const MOST = 10;

type Pinned = { products: PickedItem[] };

export function PinnedProducts({ storeSlug }: { storeSlug: string }) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/pinned-products`;
  const read = usePanelRead<PickedItem[]>(url, "products");
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  if (read.unread) return <NotRead why={read.unread} onRetry={() => void read.reload()} />;
  const items = read.view;
  if (!items) return <LoadingLine />;
  const save = async (next: PickedItem[]) => {
    setSaid(null);
    read.setView(next);
    try {
      const body = JSON.stringify({ productIds: next.map((item) => item.id) });
      const init = { method: "PUT", headers: { "content-type": "application/json" }, body };
      read.setView((await dashboardApi<Pinned>(url, init)).products);
      setSaid(t("pinned.saved"));
    } catch (error) {
      setSaid(refusal(error, ""));
      await read.reload();
    }
  };
  return (
    <Card as="section" look="lg soft" data-testid="pinned-products" className="space-y-3">
      <h2 className="font-bold text-codiq-text">{t("pinned.title")}</h2>
      <p className="text-sm leading-7 text-codiq-text-secondary">
        {t("pinned.hint", { max: num(MOST) })}
      </p>
      <SaidLine>{said}</SaidLine>
      {items.length ? (
        <ol className="space-y-1.5">
          {items.map((item, index) => (
            <PickedRow
              key={item.id}
              item={item}
              index={index}
              count={items.length}
              move={(to) => void save(movedItem(items, index, to))}
            />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-codiq-text-muted">{t("pinned.none")}</p>
      )}
      <Button variant="outline" data-testid="pinned-pick" onClick={() => setOpen(true)}>
        <Plus className="ml-1 h-4 w-4" /> {t("picker.open")}
      </Button>
      <ProductPickerDialog
        storeSlug={storeSlug}
        open={open}
        onOpenChange={setOpen}
        initial={items}
        max={MOST}
        onDone={(chosen) => void save(chosen)}
      />
    </Card>
  );
}
