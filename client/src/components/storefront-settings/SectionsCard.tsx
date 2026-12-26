import { type FormEvent } from "react";
import { ArrowDown, ArrowUp, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import type { HomeSection } from "@/lib/storefront-api";
import { arPinned } from "@/i18n/ar-pinned";
import { useTyped } from "@/lib/use-typed";
import { SaveRow } from "./fields";
import { type Settings, SettingsCard, useSection } from "./kit";

const SECTION_HINT: Record<HomeSection["key"], string> = {
  banners: "الصور الكبيرة (السلايدر)",
  pinned: arPinned["pinned.title"],
  categories: "التصنيفات",
  newest: "أحدث المنتجات",
  best_selling: "الأكثر مبيعاً — من طلبات حقيقية",
  banners_mid: "الشريط الترويجي (وسط الصفحة)",
  collections: "مجموعاتي — كلّ مجموعة شريطٌ بعنوانها",
  top_rated: "الأعلى تقييماً — من تقييمات الزبائن",
  reviews: "آراء الزبائن",
};

/** Both slider sections are pictures; collections carry each its own title (ق-279). */
const TITLELESS_SECTIONS: HomeSection["key"][] = ["banners", "banners_mid", "collections"];

export function SectionsCard({
  settings,
  base,
  onSaved,
}: {
  settings: Settings;
  base: string;
  onSaved: (settings: Settings) => void;
}) {
  const [sections, setSections] = useTyped<HomeSection[]>(settings.homeSections);
  const { busy, error, save } = useSection(base, onSaved);
  const move = (index: number, direction: -1 | 1) =>
    setSections((current) => {
      const next = [...current];
      const other = index + direction;
      if (other < 0 || other >= next.length) return current;
      [next[index], next[other]] = [next[other]!, next[index]!];
      return next;
    });
  return (
    <SettingsCard
      icon={ScrollText}
      title="أقسام الصفحة الرئيسية"
      hint="أي الأقسام تظهر، بأي ترتيب، وتحت أي عنوان. قسم بلا محتوى لا يُرسم — «الأعلى تقييماً» يحتاج أربعة منتجات مقيَّمة."
      testId="storefront-sections"
    >
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save({
            homeSections: sections.map((section) => ({
              key: section.key,
              enabled: section.enabled,
              title: section.title.trim() || null,
            })),
          });
        }}
      >
        <ul className="space-y-2">
          {sections.map((section, index) => (
            <li
              key={section.key}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-codiq-border p-2.5"
            >
              <Switch
                checked={section.enabled}
                aria-label={`إظهار ${SECTION_HINT[section.key]}`}
                onCheckedChange={(checked) =>
                  setSections((current) =>
                    current.map((entry) =>
                      entry.key === section.key ? { ...entry, enabled: checked } : entry
                    )
                  )
                }
              />
              <span className="w-40 text-xs font-bold text-codiq-text-secondary">
                {SECTION_HINT[section.key]}
              </span>
              {TITLELESS_SECTIONS.includes(section.key) ? (
                <span className="flex-1 text-xs text-codiq-text-muted">بلا عنوان</span>
              ) : (
                <TextField
                  value={section.title}
                  onChange={(event) =>
                    setSections((current) =>
                      current.map((entry) =>
                        entry.key === section.key ? { ...entry, title: event.target.value } : entry
                      )
                    )
                  }
                  maxLength={60}
                  aria-label={`عنوان ${SECTION_HINT[section.key]}`}
                  fieldSize="sm"
                  className="min-w-0 flex-1"
                />
              )}
              <span className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={index === 0}
                  aria-label="تحريك لأعلى"
                  className="h-8"
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={index === sections.length - 1}
                  aria-label="تحريك لأسفل"
                  className="h-8"
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
              </span>
            </li>
          ))}
        </ul>
        <SaveRow busy={busy} error={error} labelText="حفظ الترتيب" />
      </form>
    </SettingsCard>
  );
}
