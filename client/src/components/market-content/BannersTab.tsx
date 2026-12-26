/** «محتوى السوق» — scheduled banners, with their views and taps. */
import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { SaveRow } from "@/components/platform-market-content-parts";
import { DateField } from "@/components/ui/date-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askDelete } from "@/components/ui/confirm-dialog";
import { SelectField, TextField } from "@/components/ui/field";
import { DeleteButton } from "@/components/ui/icon-button";
import { NotRead } from "@/components/ui/not-read";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { fromBaghdadInput, toBaghdadInput } from "@/lib/baghdad-time";
import { dashboardCall as call } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import type { Banner } from "../platform-market-content-types";
import { SECTION_TITLES } from "@/market/market-links";
import { BannerTarget } from "./banner-target";
import { moved, type Report } from "./kit";
import { OrderArrows } from "./order-arrows";

const PLACEMENTS: Record<string, string> = {
  home_hero: "الرئيسيّة — أعلى",
  home_strip: "الرئيسيّة — شريط",
  categories_top: "الفئات",
  search_top: "البحث",
};

const LINKS: Record<string, string> = {
  none: "بلا رابط",
  store: "متجر",
  product: "منتج",
  category: "فئة",
  collection: "مجموعة",
  mall: "مول",
  section: "قسم",
  search: "بحث",
};

const EMPTY_BANNER = {
  placement: "home_hero",
  title: "",
  subtitle: "",
  linkKind: "none",
  linkTarget: "",
  linkName: "",
  startsAt: "",
  endsAt: "",
  sortOrder: 0,
  isActive: true,
  isAd: false,
};

/** What it leads to, in words. */
function leadsTo(row: Banner) {
  if (row.linkKind === "search") return row.linkTarget;
  if (row.linkKind === "section") return SECTION_TITLES[row.linkTarget ?? ""];
  return row.linkName ?? t("marketContent.targetGone");
}

/** The banners standing where this one stands: they are arranged among themselves. */
const beside = (rows: Banner[], row: Banner) =>
  rows.filter((other) => other.placement === row.placement);
const placeOf = (rows: Banner[], row: Banner) => {
  const all = beside(rows, row);
  return { at: all.indexOf(row), of: all.length };
};

export function BannersTab({ report }: { report: Report }) {
  const read = usePanelRead<Banner[]>("/api/platform/market/banners", "banners");
  const { view: rows, reload: load } = read;
  const { busy, act } = useAct(report.fail);
  const [draft, setDraft] = useState<typeof EMPTY_BANNER & { id?: string }>(EMPTY_BANNER);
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
    await act(async () => {
      await call(
        draft.id ? `/api/platform/market/banners/${draft.id}` : "/api/platform/market/banners",
        { method: draft.id ? "PUT" : "POST", body }
      );
      report.ok(draft.id ? "حُدّث البنر." : "أُضيف البنر.");
      setDraft(EMPTY_BANNER);
      await load();
    });
  };
  const upload = async (id: string, file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.append("image", file);
    await act(async () => {
      await call(`/api/platform/market/banners/${id}/image`, { method: "POST", body: form });
      report.ok("رُفعت الصورة.");
      await load();
    });
  };
  const remove = async (id: string) => {
    if (!(await askDelete("حذف البنر نهائياً؟"))) return;
    await act(async () => {
      await call(`/api/platform/market/banners/${id}`, { method: "DELETE" });
      report.ok("حُذف البنر.");
      await load();
    });
  };
  const move = (row: Banner, by: number) =>
    act(async () => {
      const all = beside(rows ?? [], row);
      const ids = moved(all, all.indexOf(row), by).map((one) => one.id);
      await call("/api/platform/market/banners/order", {
        method: "PUT",
        body: JSON.stringify({ ids }),
      });
      report.ok(t("marketContent.ordered"));
      await load();
    });
  return (
    <div className="space-y-4" data-testid="market-content-banners">
      <Card as="section" className="space-y-3">
        <p className="text-base font-bold text-codiq-text">{draft.id ? "تعديل بنر" : "بنر جديد"}</p>
        <div className="grid items-start gap-3 sm:grid-cols-2">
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
          <div className="space-y-2">
            <SelectField
              aria-label={t("fieldName.bannerLinkKind")}
              value={draft.linkKind}
              onChange={(event) =>
                setDraft({ ...draft, linkKind: event.target.value, linkTarget: "", linkName: "" })
              }
              data-testid="banner-link-kind"
            >
              {Object.entries(LINKS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>
            <BannerTarget
              {...draft}
              report={report}
              onChange={(chosen) => setDraft({ ...draft, ...chosen })}
            />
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
          disabled={
            busy || !draft.title.trim() || (draft.linkKind !== "none" && !draft.linkTarget.trim())
          }
          onSave={() => void save()}
          onCancel={() => setDraft(EMPTY_BANNER)}
          label={draft.id ? "حفظ" : "إضافة"}
          testId="banner-save"
        />
      </Card>
      {read.unread ? <NotRead why={read.unread} onRetry={() => void load()} /> : null}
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
                {row.linkTarget ? `: ${leadsTo(row)}` : ""} ·{" "}
                {t("marketContent.bannerCounts", {
                  views: num(row.views),
                  clicks: num(row.clicks),
                })}
              </p>
            </div>
            <OrderArrows {...placeOf(rows, row)} busy={busy} onMove={(by) => void move(row, by)} />
            <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-codiq-accent">
              <ImagePlus className="h-4 w-4" /> صورة
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => void upload(row.id, event.target.files?.[0])}
                className="sr-only"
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
                  linkName: row.linkName ?? "",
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
