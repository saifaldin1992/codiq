/** «محتوى السوق» — the front page: which blocks it shows, and their order. */
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/field";
import { DeleteButton, IconButton } from "@/components/ui/icon-button";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { dashboardCall as call } from "@/lib/dashboard-api";
import type { Report } from "./kit";

type HomeSection = {
  kind: string;
  title: string | null;
  isActive: boolean;
  config: Record<string, unknown>;
};

const KIND_LABELS: Record<string, string> = {
  banners: "بنرات",
  categories: "الفئات",
  products: "قائمة منتجات",
  stores: "قائمة متاجر",
  collections: "المجموعات",
  malls: "المولات",
  recently_viewed: "شاهدته مؤخراً",
  for_you: "مقترح لك",
};

const PRODUCT_PRESETS: { label: string; title: string; config: Record<string, unknown> }[] = [
  {
    label: "أفضل التخفيضات",
    title: "أفضل التخفيضات",
    config: { sort: "discount", discount: "any", section: "discounts" },
  },
  {
    label: "نصف السعر",
    title: "نصف السعر",
    config: { sort: "discount", discount: "50", section: "half-price" },
  },
  { label: "وصل حديثاً", title: "وصل حديثاً", config: { sort: "newest", section: "new" } },
  {
    label: "الأكثر شعبية",
    title: "الأكثر شعبية",
    config: { sort: "trending", section: "trending" },
  },
  {
    label: "الأكثر مبيعاً هذا الأسبوع",
    title: "الأكثر مبيعاً",
    config: { sort: "best_selling", period: "week", section: "best-sellers" },
  },
  {
    label: "ينفد قريباً",
    title: "ينفد قريباً",
    config: { sort: "best_selling", sellsFast: true, section: "sells-fast" },
  },
  {
    label: "الطلب المسبق",
    title: "احجزها قبل وصولها",
    config: { sort: "newest", preorder: true, section: "preorders" },
  },
  {
    label: "الأعلى تقييماً",
    title: "الأعلى تقييماً",
    config: { sort: "rating", section: "top-rated" },
  },
];

export function HomeTab({ report }: { report: Report }) {
  const read = usePanelRead<HomeSection[]>("/api/platform/market/home-sections", "sections");
  const [sections, setSections] = useState<HomeSection[] | null>(null);
  const [preset, setPreset] = useState("0");
  const { busy, act } = useAct(report.fail);
  const saved = read.view;
  useEffect(() => {
    if (!saved) return;
    setSections(
      saved.map(({ kind, title, isActive, config }) => ({ kind, title, isActive, config }))
    );
  }, [saved]);
  if (read.unread) return <NotRead why={read.unread} onRetry={() => void read.reload()} />;
  if (!sections) return <LoadingLine />;
  const move = (at: number, by: number) => {
    const next = [...sections];
    const [row] = next.splice(at, 1);
    next.splice(at + by, 0, row);
    setSections(next);
  };
  const patch = (at: number, change: Partial<HomeSection>) =>
    setSections(sections.map((row, index) => (index === at ? { ...row, ...change } : row)));
  const add = (section: HomeSection) => setSections([...sections, section]);
  const save = () =>
    act(async () => {
      await call("/api/platform/market/home-sections", {
        method: "PUT",
        body: JSON.stringify({ sections }),
      });
      report.ok("حُفظت واجهة السوق.");
    });
  return (
    <Card as="section" className="space-y-3" data-testid="market-content-home">
      <p className="text-sm text-codiq-text-secondary">
        رتّب كتل الصفحة الرئيسيّة كما يراها المتسوّق من الأعلى إلى الأسفل. الكتلة المطفأة لا تظهر.
      </p>
      <ul className="space-y-2">
        {sections.map((section, at) => (
          <li
            key={at}
            className="flex flex-wrap items-center gap-2 rounded-xl bg-codiq-surface-sunken p-2"
            data-testid={`market-home-block-${at}`}
          >
            <span className="w-24 text-xs font-bold text-codiq-text-secondary">
              {KIND_LABELS[section.kind] ?? section.kind}
              {section.kind === "banners"
                ? ` · ${String(section.config.placement) === "home_strip" ? "شريط" : "رئيسيّ"}`
                : ""}
            </span>
            {section.kind === "banners" ? (
              <span className="flex-1" />
            ) : (
              <TextField
                value={section.title ?? ""}
                onChange={(event) => patch(at, { title: event.target.value })}
                className="flex-1"
                aria-label="عنوان الكتلة"
              />
            )}
            <label className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={section.isActive}
                onChange={(event) => patch(at, { isActive: event.target.checked })}
              />{" "}
              ظاهرة
            </label>
            <IconButton
              icon={ArrowUp}
              label="أعلى"
              disabled={at === 0}
              onClick={() => move(at, -1)}
            />
            <IconButton
              icon={ArrowDown}
              label="أسفل"
              disabled={at === sections.length - 1}
              onClick={() => move(at, 1)}
            />
            <DeleteButton
              label="حذف"
              onClick={() => setSections(sections.filter((_, index) => index !== at))}
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <SelectField
          value={preset}
          onChange={(event) => setPreset(event.target.value)}
          className="w-auto"
          aria-label="قائمة منتجات جاهزة"
        >
          {PRODUCT_PRESETS.map((row, index) => (
            <option key={row.label} value={index}>
              {row.label}
            </option>
          ))}
        </SelectField>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const row = PRODUCT_PRESETS[Number(preset)];
            add({ kind: "products", title: row.title, isActive: true, config: row.config });
          }}
        >
          <Plus className="h-4 w-4" /> قائمة منتجات
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            add({
              kind: "banners",
              title: null,
              isActive: true,
              config: { placement: "home_strip" },
            })
          }
        >
          <Plus className="h-4 w-4" /> شريط بنرات
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            add({
              kind: "stores",
              title: "سفراء السوق",
              isActive: true,
              config: { sort: "recommended", ambassador: true },
            })
          }
        >
          <Plus className="h-4 w-4" /> متاجر
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            add({ kind: "collections", title: "مجموعات مختارة", isActive: true, config: {} })
          }
        >
          <Plus className="h-4 w-4" /> مجموعات
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => add({ kind: "malls", title: "المولات", isActive: true, config: {} })}
        >
          <Plus className="h-4 w-4" /> مولات
        </Button>
      </div>
      <Button disabled={busy} onClick={() => void save()} data-testid="market-home-save">
        حفظ الترتيب
      </Button>
    </Card>
  );
}
