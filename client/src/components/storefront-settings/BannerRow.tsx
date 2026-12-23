import { FormEvent, useEffect, useState } from "react";
import { ArrowDown, ArrowLeftRight, ArrowUp, Eye, EyeOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import type { Banner } from "../storefront-settings-types";
import { HIDDEN } from "./fields";

export function BannerRow({
  banner,
  index,
  count,
  busy,
  onMove,
  onPlacement,
  onToggle,
  onDelete,
  onSave,
}: {
  banner: Banner;
  index: number;
  count: number;
  busy: boolean;
  onMove: (direction: -1 | 1) => void;
  onPlacement: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onSave: (body: { linkUrl: string; altText: string }) => void;
}) {
  const [link, setLink] = useState(banner.linkUrl ?? "");
  const [alt, setAlt] = useState(banner.altText ?? "");
  useEffect(() => {
    setLink(banner.linkUrl ?? "");
    setAlt(banner.altText ?? "");
  }, [banner.linkUrl, banner.altText]);
  return (
    <Card
      as="li"
      look="sm line"
      data-testid="banner-row"
      className={`flex flex-col gap-3 sm:flex-row ${banner.isActive ? "" : HIDDEN}`}
    >
      <img
        loading="lazy"
        src={banner.url}
        alt={banner.altText ?? ""}
        className="h-24 w-full shrink-0 rounded-xl object-cover sm:w-40"
      />
      <form
        className="grid flex-1 gap-2 sm:grid-cols-2"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          onSave({ linkUrl: link.trim(), altText: alt.trim() });
        }}
      >
        <label className="space-y-1 text-[11px] font-bold text-codiq-text-secondary">
          رابط عند النقر{" "}
          <span className="font-semibold text-codiq-text-muted">(اختياري، https)</span>
          <TextField
            value={link}
            onChange={(event) => setLink(event.target.value)}
            dir="ltr"
            placeholder="https://…"
            fieldSize="sm"
          />
        </label>
        <label className="space-y-1 text-[11px] font-bold text-codiq-text-secondary">
          وصف الصورة <span className="font-semibold text-codiq-text-muted">(لقارئ الشاشة)</span>
          <TextField
            value={alt}
            onChange={(event) => setAlt(event.target.value)}
            maxLength={200}
            placeholder="مثال: عرض العيد"
            fieldSize="sm"
          />
        </label>
        <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
          <Button type="submit" size="sm" variant="outline" disabled={busy} className="h-8 text-xs">
            حفظ
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy || index === 0}
            aria-label="تحريك لأعلى"
            className="h-8"
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy || index === count - 1}
            aria-label="تحريك لأسفل"
            className="h-8"
            onClick={() => onMove(1)}
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            className="h-8 text-xs"
            onClick={onToggle}
          >
            {banner.isActive ? (
              <>
                <EyeOff className="ml-1 h-4 w-4" />
                إخفاء
              </>
            ) : (
              <>
                <Eye className="ml-1 h-4 w-4" />
                إظهار
              </>
            )}
          </Button>
          {/* ق-210: the slide keeps its bytes, link and description when it changes sliders. */}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            className="h-8 text-xs"
            onClick={onPlacement}
          >
            <ArrowLeftRight className="ml-1 h-4 w-4" />
            {banner.placement === "mid" ? "إلى السلايدر الرئيسي" : "إلى الشريط الترويجي"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            className="h-8 text-xs text-codiq-danger"
            onClick={onDelete}
          >
            <Trash2 className="ml-1 h-4 w-4" />
            حذف
          </Button>
          {!banner.isActive ? (
            <span className="text-[11px] font-bold text-codiq-text-muted">مخفية عن الزبائن</span>
          ) : null}
        </div>
      </form>
    </Card>
  );
}
