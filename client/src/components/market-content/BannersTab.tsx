/** «محتوى السوق» — scheduled banners, with their views and taps. */
import { useCallback, useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { SaveRow } from "@/components/platform-market-content-parts";
import { DateField } from "@/components/ui/date-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askDelete } from "@/components/ui/confirm-dialog";
import { SelectField, TextField } from "@/components/ui/field";
import { DeleteButton } from "@/components/ui/icon-button";
import { t } from "@/i18n";
import { fromBaghdadInput, toBaghdadInput } from "@/lib/baghdad-time";
import { dashboardCall as call } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import type { Banner } from "../platform-market-content-types";
import type { Report } from "./kit";

const PLACEMENTS: Record<string, string> = {
  home_hero: "الرئيسيّة — أعلى",
  home_strip: "الرئيسيّة — شريط",
  categories_top: "الفئات",
  search_top: "البحث",
};

const LINKS: Record<string, string> = {
  none: "بلا رابط",
  store: "متجر (الرابط المختصر)",
  product: "منتج (رقمه)",
  category: "فئة (الرابط)",
  collection: "مجموعة (الرابط)",
  mall: "مول (الرابط)",
  section: "قسم",
  search: "بحث (كلمة)",
};

const EMPTY_BANNER = {
  placement: "home_hero",
  title: "",
  subtitle: "",
  linkKind: "none",
  linkTarget: "",
  startsAt: "",
  endsAt: "",
  sortOrder: 0,
  isActive: true,
  isAd: false,
};

export function BannersTab({ report }: { report: Report }) {
  const [rows, setRows] = useState<Banner[] | null>(null);
  const [draft, setDraft] = useState<typeof EMPTY_BANNER & { id?: string }>(EMPTY_BANNER);
  const load = useCallback(
    () =>
      call<{ banners: Banner[] }>("/api/platform/market/banners")
        .then((body) => setRows(body.banners))
        .catch((error: Error) => report.fail(error.message)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    void load();
  }, [load]);
  const save = async () => {
    const body = JSON.stringify({
      placement: draft.placement,
      title: draft.title,
      subtitle: draft.subtitle.trim() || null,
      linkKind: draft.linkKind,
      linkTarget: draft.linkKind === "none" ? null : draft.linkTarget.trim() || null,
      startsAt: draft.startsAt ? fromBaghdadInput(draft.startsAt) : null,
      endsAt: draft.endsAt ? fromBaghdadInput(draft.endsAt) : null,
      sortOrder: draft.sortOrder,
      isActive: draft.isActive,
      isAd: draft.isAd,
    });
    try {
      await call(
        draft.id ? `/api/platform/market/banners/${draft.id}` : "/api/platform/market/banners",
        { method: draft.id ? "PUT" : "POST", body }
      );
      report.ok(draft.id ? "حُدّث البنر." : "أُضيف البنر.");
      setDraft(EMPTY_BANNER);
      await load();
    } catch (error) {
      report.fail((error as Error).message);
    }
  };
  const upload = async (id: string, file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.append("image", file);
    try {
      await call(`/api/platform/market/banners/${id}/image`, { method: "POST", body: form });
      report.ok("رُفعت الصورة.");
      await load();
    } catch (error) {
      report.fail((error as Error).message);
    }
  };
  const remove = async (id: string) => {
    if (!(await askDelete("حذف البنر نهائياً؟"))) return;
    try {
      await call(`/api/platform/market/banners/${id}`, { method: "DELETE" });
      report.ok("حُذف البنر.");
      await load();
    } catch (error) {
      report.fail((error as Error).message);
    }
  };
  return (
    <div className="space-y-4" data-testid="market-content-banners">
      <Card as="section" className="space-y-3">
        <p className="text-base font-bold text-codiq-text">{draft.id ? "تعديل بنر" : "بنر جديد"}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            placeholder="العنوان"
            maxLength={80}
            data-testid="banner-title"
          />
          <TextField
            value={draft.subtitle}
            onChange={(event) => setDraft({ ...draft, subtitle: event.target.value })}
            placeholder="سطر ثانٍ (اختياريّ)"
            maxLength={140}
          />
          <SelectField
            aria-label={t("fieldName.bannerPlacement")}
            value={draft.placement}
            onChange={(event) => setDraft({ ...draft, placement: event.target.value })}
          >
            {Object.entries(PLACEMENTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <div className="flex gap-2">
            <SelectField
              aria-label={t("fieldName.bannerLinkKind")}
              value={draft.linkKind}
              onChange={(event) => setDraft({ ...draft, linkKind: event.target.value })}
              data-testid="banner-link-kind"
            >
              {Object.entries(LINKS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>
            {draft.linkKind !== "none" ? (
              <TextField
                value={draft.linkTarget}
                onChange={(event) => setDraft({ ...draft, linkTarget: event.target.value })}
                placeholder={draft.linkKind === "section" ? "discounts" : "الوجهة"}
                dir="ltr"
                data-testid="banner-link-target"
              />
            ) : null}
          </div>
          <label className="space-y-1 text-xs">
            <span>يبدأ (اختياريّ)</span>
            <DateField
              type="datetime-local"
              value={draft.startsAt}
              onChange={(event) => setDraft({ ...draft, startsAt: event.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>ينتهي (اختياريّ)</span>
            <DateField
              type="datetime-local"
              value={draft.endsAt}
              onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
            />{" "}
            مفعّل
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.isAd}
              onChange={(event) => setDraft({ ...draft, isAd: event.target.checked })}
            />{" "}
            إعلان مدفوع (تظهر عليه كلمة «إعلان»)
          </label>
        </div>
        <SaveRow
          editing={Boolean(draft.id)}
          disabled={!draft.title.trim()}
          onSave={() => void save()}
          onCancel={() => setDraft(EMPTY_BANNER)}
          label={draft.id ? "حفظ" : "إضافة"}
          testId="banner-save"
        />
      </Card>
      <ul className="space-y-2">
        {rows?.map((row) => (
          <Card
            as="li"
            look="sm line"
            key={row.id}
            className="flex flex-wrap items-center gap-3"
            data-testid={`banner-row-${row.id}`}
          >
            <div className="h-14 w-28 overflow-hidden rounded-xl bg-codiq-accent-soft">
              {row.imageUrl ? (
                <img
                  loading="lazy"
                  src={row.imageUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-codiq-text">
                {row.title}{" "}
                {row.isActive ? "" : <span className="text-xs text-codiq-text-muted">· مطفأ</span>}
              </p>
              <p className="text-xs text-codiq-text-muted">
                {PLACEMENTS[row.placement]} · {LINKS[row.linkKind]}
                {row.linkTarget ? `: ${row.linkTarget}` : ""} ·{" "}
                {t("marketContent.bannerCounts", {
                  views: num(row.views),
                  clicks: num(row.clicks),
                })}
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-codiq-accent">
              <ImagePlus className="h-4 w-4" /> صورة
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(event) => void upload(row.id, event.target.files?.[0])}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setDraft({
                  id: row.id,
                  placement: row.placement,
                  title: row.title,
                  subtitle: row.subtitle ?? "",
                  linkKind: row.linkKind,
                  linkTarget: row.linkTarget ?? "",
                  startsAt: toBaghdadInput(row.startsAt),
                  endsAt: toBaghdadInput(row.endsAt),
                  sortOrder: row.sortOrder,
                  isActive: row.isActive,
                  isAd: row.isAd,
                })
              }
            >
              تعديل
            </Button>
            <DeleteButton label="حذف" onClick={() => void remove(row.id)} />
          </Card>
        ))}
      </ul>
    </div>
  );
}
