import { useCallback, useEffect, useState } from "react";
import { ImagePlus, Upload } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import type { Banner, BannerPlacement } from "../storefront-settings-types";
import { BannerRow } from "./BannerRow";
import { call, SettingsCard } from "./kit";
import { num } from "@/lib/locale";
import { t } from "@/i18n";

/** ق-210: `placement` says which of the front page's two sliders the slide belongs to. */
const PLACEMENT_LABEL: Record<BannerPlacement, string> = {
  hero: "السلايدر الرئيسي — أعلى الصفحة",
  mid: "الشريط الترويجي — وسط الصفحة",
};

const MAX_PER_PLACEMENT = 12;

export function BannersCard({ storeSlug }: { storeSlug: string }) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/banners`;
  const [banners, setBanners] = useState<Banner[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const result = await call<{ banners: Banner[] }>(base);
      setBanners(result.banners);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تحميل الصور.");
    }
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);
  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر الحفظ.");
    } finally {
      setBusy(false);
    }
  }
  // ق-210: which slider the next upload joins — a chooser, not a guess: a tall hero photograph
  // and a wide promo band uploaded in the same minute mean two different things.
  const [placement, setPlacement] = useState<BannerPlacement>("hero");
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    await run(async () => {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("image", file);
        form.append("placement", placement);
        await call(base, { method: "POST", body: form });
      }
    });
  }
  const patch = (id: string, body: Record<string, unknown>) =>
    call(
      `/api/merchant/stores/${encodeURIComponent(storeSlug)}/banners/${encodeURIComponent(id)}`,
      { method: "PATCH", body: JSON.stringify(body) }
    );
  const remove = (id: string) =>
    call(
      `/api/merchant/stores/${encodeURIComponent(storeSlug)}/banners/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
  // Reordering happens INSIDE one slider: the two lists are two pages of the shop.
  async function move(group: Banner[], index: number, direction: -1 | 1) {
    const other = index + direction;
    if (other < 0 || other >= group.length) return;
    const a = group[index]!;
    const b = group[other]!;
    // Two slides swap their positions; when the stored orders happen to be equal, spread them.
    const [orderA, orderB] =
      a.sortOrder === b.sortOrder ? [other, index] : [b.sortOrder, a.sortOrder];
    await run(async () => {
      await patch(a.id, { sortOrder: orderA });
      await patch(b.id, { sortOrder: orderB });
    });
  }
  const groupOf = (target: BannerPlacement) =>
    (banners ?? []).filter((banner) => (banner.placement ?? "hero") === target);
  const chosen = groupOf(placement);
  return (
    <SettingsCard
      icon={ImagePlus}
      title="الصور الكبيرة"
      hint="صور صفحتك الرئيسية: السلايدر الذي يفتح المتجر، والشريط الترويجي بين الأقسام — حتى 12 صورة لكل موضع، بترتيبك، مع رابط اختياري لكل صورة. أخفِ صورة موسمية بدل حذفها لتعود بلا رفع جديد."
      testId="storefront-banners"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-codiq-text-secondary">موضع الصور الجديدة:</span>
        {(["hero", "mid"] as const).map((target) => (
          <Chip
            on={placement === target}
            key={target}
            data-testid={`banner-placement-${target}`}
            onClick={() => setPlacement(target)}
          >
            {PLACEMENT_LABEL[target]}
          </Chip>
        ))}
      </div>
      <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-codiq-accent px-4 py-2.5 text-sm font-bold text-codiq-on-fill hover:bg-codiq-accent-hover">
        <Upload className="h-4 w-4" />
        {busy ? "جارٍ الرفع…" : "رفع صور"}
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          data-testid="banner-input"
          disabled={busy || chosen.length >= MAX_PER_PLACEMENT}
          onChange={(event) => {
            void upload(event.target.files);
            event.target.value = "";
          }}
        />
      </label>
      <p className="mt-2 text-[11px] text-codiq-text-muted">
        {placement === "hero"
          ? "الأفضل 1600×700 بكسل أو أعرض."
          : "الأفضل 1600×450 بكسل — شريط عريض وقصير."}{" "}
        {banners ? t("count.of", { n: chosen.length, max: MAX_PER_PLACEMENT }) : ""}
      </p>
      <Notice tone="danger" size="sm" className="mt-2">
        {error}
      </Notice>
      {banners === null ? (
        <LoadingLine className="mt-4 text-xs" />
      ) : banners.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-codiq-surface-sunken p-4 text-xs leading-6 text-codiq-text-muted">
          لا صور بعد — تظهر رئيسية متجرك بلا سلايدر حتى ترفع أول صورة.
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          {(["hero", "mid"] as const).map((target) => {
            const group = groupOf(target);
            if (!group.length) return null;
            return (
              <section key={target} data-testid={`banner-group-${target}`}>
                <h3 className="text-xs font-black text-codiq-text-secondary">
                  {PLACEMENT_LABEL[target]}{" "}
                  <span className="font-bold text-codiq-text-muted">({num(group.length)})</span>
                </h3>
                <ul className="mt-2 space-y-3">
                  {group.map((banner, index) => (
                    <BannerRow
                      key={banner.id}
                      banner={banner}
                      index={index}
                      count={group.length}
                      busy={busy}
                      onMove={(direction) => void move(group, index, direction)}
                      onPlacement={() =>
                        void run(() =>
                          patch(banner.id, { placement: target === "hero" ? "mid" : "hero" })
                        )
                      }
                      onToggle={() =>
                        void run(() => patch(banner.id, { isActive: !banner.isActive }))
                      }
                      onDelete={async () => {
                        const detail = "الإخفاء يبقيها لتعود لاحقاً بلا رفع.";
                        const options = { detail, confirmLabel: "حذف", destructive: true };
                        if (await askConfirm("حذف هذه الصورة نهائياً؟", options))
                          void run(() => remove(banner.id));
                      }}
                      onSave={(body) => void run(() => patch(banner.id, body))}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </SettingsCard>
  );
}
