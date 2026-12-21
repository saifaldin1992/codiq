import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleDotDashed,
  Cloud,
  Database,
  GitPullRequest,
  Layers3,
  LockKeyhole,
  Menu,
  Network,
  PanelTop,
  Route,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  architectureLayers,
  engineeringFacts,
  engineeringGates,
  roadmapStages,
  type ArchitectureLayer,
  type RoadmapStage,
} from "@/lib/engineering-roadmap-data";

type TimelineFilter = "all" | "product" | "readiness";

const toneClasses: Record<
  ArchitectureLayer["tone"],
  { ring: string; surface: string; icon: string; line: string }
> = {
  blue: {
    ring: "border-codiq-accent-tint", surface: "bg-codiq-accent-soft",
    icon: "text-codiq-accent", line: "bg-codiq-accent/60",
  },
  violet: {
    ring: "border-codiq-highlight/30", surface: "bg-codiq-accent-soft",
    icon: "text-codiq-highlight", line: "bg-codiq-highlight/60",
  },
  teal: {
    ring: "border-codiq-success-border", surface: "bg-codiq-success-soft",
    icon: "text-codiq-success", line: "bg-codiq-success/60",
  },
  amber: {
    ring: "border-codiq-warning-border", surface: "bg-codiq-warning-soft",
    icon: "text-codiq-warning", line: "bg-codiq-rating",
  },
  slate: {
    ring: "border-codiq-border-strong", surface: "bg-codiq-canvas",
    icon: "text-codiq-text-secondary", line: "bg-codiq-text-muted/60",
  },
};

const statusClasses: Record<RoadmapStage["status"], string> = {
  "مواءمة مطلوبة": "bg-codiq-warning-soft text-codiq-warning ring-codiq-warning-border",
  "قرار مالك مطلوب": "bg-codiq-accent-soft text-codiq-highlight ring-codiq-highlight/30",
  مخططة: "bg-codiq-accent-soft text-codiq-accent-hover ring-codiq-accent-tint",
  "بوابة إلزامية": "bg-codiq-success-soft text-codiq-success ring-codiq-success-border",
};

const riskClasses: Record<RoadmapStage["risk"], string> = {
  عالٍ: "bg-codiq-danger-soft text-codiq-danger-on-soft",
  متوسط: "bg-codiq-warning-soft text-codiq-warning",
  منهجي: "bg-codiq-accent-soft text-codiq-accent-on-soft",
};

function LayerIcon({ id, className }: { id: string; className?: string }) {
  const icons = {
    experience: PanelTop,
    api: Route,
    domain: Network,
    data: Database,
    operations: Cloud,
  } as const;
  const Icon = icons[id as keyof typeof icons] ?? Layers3;
  return <Icon className={className} strokeWidth={1.9} />;
}

function StatusDot({ state }: { state: "done" | "blocked" | "planned" }) {
  if (state === "done")
    return <CheckCircle2 className="h-4 w-4 text-codiq-success" aria-hidden="true" />;
  if (state === "blocked")
    return <CircleAlert className="h-4 w-4 text-codiq-rating" aria-hidden="true" />;
  return <CircleDotDashed className="h-4 w-4 text-codiq-text-muted" aria-hidden="true" />;
}

function ArchitectureMap({
  activeLayer,
  onLayerChange,
}: {
  activeLayer: ArchitectureLayer;
  onLayerChange: (layer: ArchitectureLayer) => void;
}) {
  return (
    <section
      aria-labelledby="architecture-map-title"
      className="rounded-[28px] border border-codiq-surface bg-codiq-surface p-5 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-7"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-[0.12em] text-codiq-accent">
            خريطة حية للحدود
          </p>
          <h2
            id="architecture-map-title"
            className="mt-1 text-xl font-bold tracking-[-0.035em] text-codiq-text"
          >
            طبقات النظام الحالية
          </h2>
        </div>
        <p className="max-w-sm text-sm leading-6 text-codiq-text-muted">
          اختر طبقة لعرض مسؤوليتها وأصعب تحدٍّ ينتظرها في خارطة التنفيذ.
        </p>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(250px,0.7fr)]">
        <div className="relative overflow-hidden rounded-[24px] border border-codiq-border bg-[radial-gradient(circle_at_88%_8%,rgba(197,219,255,0.56),transparent_34%),linear-gradient(135deg,var(--codiq-surface-sunken),var(--codiq-canvas))] p-4 sm:p-5">
          <div className="absolute bottom-0 left-8 top-0 w-px bg-gradient-to-b from-transparent via-codiq-border-strong to-transparent" />
          <div className="relative space-y-3">
            {architectureLayers.map((layer, index) => {
              const tone = toneClasses[layer.tone];
              const active = layer.id === activeLayer.id;
              return (
                <div key={layer.id} className="relative flex gap-3">
                  <div
                    className={`z-10 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone.surface} ${tone.icon} ring-1 ${tone.ring}`}
                  >
                    <LayerIcon id={layer.id} className="h-[18px] w-[18px]" />
                  </div>
                  <button
                    type="button"
                    onClick={() => onLayerChange(layer)}
                    className={`group flex min-w-0 flex-1 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-right transition-all duration-200 active:scale-[0.99] ${active ? `${tone.surface} ${tone.ring} shadow-[0_8px_18px_rgba(40,62,98,0.07)]` : "border-codiq-surface bg-white/75 hover:border-codiq-border-strong hover:bg-codiq-surface"}`}
                    aria-pressed={active}
                  >
                    <span className="min-w-0">
                      <span
                        className={`block text-sm font-bold ${active ? "text-codiq-text" : "text-codiq-text"}`}
                      >
                        {layer.label}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-codiq-text-muted">
                        {layer.technologies.slice(0, 3).join(" · ")}
                      </span>
                    </span>
                    <ChevronLeft
                      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${active ? `${tone.icon} -translate-x-0.5` : "text-codiq-text-muted group-hover:-translate-x-0.5"}`}
                    />
                  </button>
                  {index < architectureLayers.length - 1 ? (
                    <span className={`absolute right-4 top-9 h-3 w-0.5 ${tone.line}/50`} />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        <aside
          className={`rounded-[24px] border p-5 ${toneClasses[activeLayer.tone].surface} ${toneClasses[activeLayer.tone].ring}`}
          aria-live="polite"
        >
          <div
            className={`grid h-11 w-11 place-items-center rounded-2xl bg-codiq-surface ${toneClasses[activeLayer.tone].icon} shadow-sm`}
          >
            <LayerIcon id={activeLayer.id} className="h-5 w-5" />
          </div>
          <p className={`mt-5 text-xs font-bold ${toneClasses[activeLayer.tone].icon}`}>
            الطبقة المحددة
          </p>
          <h3 className="mt-1 text-lg font-bold text-codiq-text">{activeLayer.label}</h3>
          <p className="mt-3 text-sm leading-7 text-codiq-text-secondary">
            {activeLayer.responsibility}
          </p>
          <div className="mt-5 rounded-2xl bg-white/75 p-3.5">
            <p className="flex items-center gap-2 text-xs font-bold text-codiq-text">
              <AlertTriangle className="h-4 w-4 text-codiq-rating" /> التحدي القادم
            </p>
            <p className="mt-2 text-xs leading-6 text-codiq-text-secondary">
              {activeLayer.challenge}
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-1.5">
            {activeLayer.technologies.map((technology) => (
              <span
                key={technology}
                className="rounded-full bg-codiq-surface px-2.5 py-1 text-[11px] font-semibold text-codiq-text-secondary shadow-sm"
              >
                {technology}
              </span>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}

function StageCard({
  stage,
  selected,
  onSelect,
}: {
  stage: RoadmapStage;
  selected: boolean;
  onSelect: (stage: RoadmapStage) => void;
}) {
  const Icon = stage.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(stage)}
      className={`group relative w-full overflow-hidden rounded-[22px] border p-4 text-right transition-all duration-200 active:scale-[0.99] ${selected ? "border-codiq-accent/40 bg-codiq-canvas shadow-[0_12px_28px_rgba(41,95,177,0.1)]" : "border-codiq-border bg-codiq-surface hover:-translate-y-0.5 hover:border-codiq-border-strong hover:shadow-[0_12px_26px_rgba(31,55,98,0.065)]"}`}
      aria-pressed={selected}
    >
      <span
        className={`absolute left-0 top-0 h-full w-1 ${selected ? "bg-codiq-accent" : "bg-transparent"}`}
      />
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-center gap-3">
          <span
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${selected ? "bg-codiq-accent-soft text-codiq-accent-on-soft" : "bg-codiq-canvas text-codiq-text-secondary"}`}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] font-bold text-codiq-accent">
              المرحلة {stage.phase}
            </span>
            <span className="mt-0.5 block text-sm font-bold leading-5 text-codiq-text">
              {stage.title}
            </span>
          </span>
        </span>
        <ChevronLeft
          className={`mt-1 h-4 w-4 shrink-0 ${selected ? "text-codiq-accent" : "text-codiq-text-muted"}`}
        />
      </span>
      <span className="mt-3 block text-xs leading-5 text-codiq-text-muted">
        {stage.emphasis}
      </span>
      <span className="mt-3 flex flex-wrap gap-1.5">
        <span
          className={`rounded-full px-2 py-1 text-[10px] font-bold ring-1 ring-inset ${statusClasses[stage.status]}`}
        >
          {stage.status}
        </span>
        <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${riskClasses[stage.risk]}`}>
          مخاطر {stage.risk}
        </span>
      </span>
    </button>
  );
}

export default function EngineeringArchitectureDashboard() {
  const [, navigate] = useLocation();
  const [activeLayer, setActiveLayer] = useState(architectureLayers[0]);
  const [activeStage, setActiveStage] = useState(roadmapStages[0]);
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>("all");
  const [mobileOpen, setMobileOpen] = useState(false);
  const visibleStages = useMemo(
    () =>
      timelineFilter === "all"
        ? roadmapStages
        : roadmapStages.filter((stage) => stage.group === timelineFilter),
    [timelineFilter]
  );

  return (
    <div className="min-h-screen bg-codiq-canvas text-codiq-text">
      <header className="sticky top-0 z-40 border-b border-codiq-border bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-codiq-accent text-codiq-on-fill shadow-[0_10px_20px_rgba(30,111,219,0.25)]">
              <Layers3 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold tracking-[-0.04em] text-codiq-text">
                Codiq{" "}
                <span className="font-medium text-codiq-text-muted">· مسار الهندسة</span>
              </p>
              <p className="hidden text-xs text-codiq-text-muted sm:block">
                خريطة المعمارية والبوابات التنفيذية
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-2 md:flex">
            <span className="rounded-full bg-codiq-success-soft px-3 py-1.5 text-xs font-bold text-codiq-success">
              <CheckCircle2 className="ml-1 inline h-3.5 w-3.5" />
              {engineeringFacts.completedFoundation}
            </span>
            <span className="rounded-full bg-codiq-warning-soft px-3 py-1.5 text-xs font-bold text-codiq-warning">
              <CircleAlert className="ml-1 inline h-3.5 w-3.5" />
              {engineeringFacts.blockedCurrent}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-xs font-bold text-codiq-text-secondary transition-colors hover:bg-codiq-canvas active:scale-[0.97]"
          >
            <ArrowLeft className="h-4 w-4" />{" "}
            <span className="hidden sm:inline">الصفحة الرئيسية</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 lg:px-10 lg:py-10">
        <section className="relative overflow-hidden rounded-[32px] border border-codiq-border-strong bg-codiq-brand-deep px-6 py-7 text-white shadow-[0_20px_50px_rgba(26,53,94,0.19)] sm:px-9 sm:py-9">
          <div className="absolute -left-20 -top-28 h-64 w-64 rounded-full bg-codiq-accent/30 blur-3xl" />
          <div className="absolute bottom-0 right-1/4 h-52 w-52 rounded-full bg-codiq-success/15 blur-3xl" />
          <div className="relative grid gap-8 xl:grid-cols-[minmax(0,1.2fr)_minmax(390px,0.8fr)] xl:items-end">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white/90">
                <Sparkles className="h-3.5 w-3.5 text-codiq-brand-spark" />
                لوحة متابعة توثيقية · لا تنفذ أي
                مرحلة تلقائياً
              </div>
              <h1 className="mt-5 max-w-3xl text-3xl font-bold leading-tight tracking-[-0.045em] sm:text-[40px]">
                المعمارية ثابتة.
                <br />
                <span className="text-codiq-brand-spark">
                  البوابة الصحيحة تحدد سرعة التوسع.
                </span>
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-white/70">
                واجهة داخلية لقراءة الوضع التقني: طبقات النظام الفعلية، نقطة التعطيل التشغيلية، وما
                الذي يجب إثباته قبل العبور إلى كل مرحلة من 12 إلى 26.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
              <div className="rounded-2xl border border-white/10 bg-white/[0.08] p-4">
                <p className="text-[11px] font-bold text-white/70">الأساس المنجز</p>
                <p className="mt-1 text-lg font-bold">1–11A</p>
                <p className="mt-1 text-xs text-white/70">هوية، عزل، Storefront وCI</p>
              </div>
              <div className="rounded-2xl border border-codiq-rating/20 bg-codiq-rating/10 p-4">
                <p className="text-[11px] font-bold text-codiq-rating">البوابة الحالية</p>
                <p className="mt-1 text-lg font-bold text-white">11B</p>
                <p className="mt-1 text-xs text-codiq-rating/80">staging منفصلة غير مؤكدة</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.08] p-4">
                <p className="text-[11px] font-bold text-white/70">المراحل التالية</p>
                <p className="mt-1 text-lg font-bold">{engineeringFacts.upcomingCount} مرحلة</p>
                <p className="mt-1 text-xs text-white/70">من مواءمة المنتج إلى جاهزية عالمية</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-5 grid gap-4 lg:grid-cols-3" aria-label="حالة التشغيل الأساسية">
          <article className="rounded-[23px] border border-codiq-surface bg-codiq-surface p-5 shadow-[0_10px_24px_rgba(31,55,98,0.045)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-codiq-text-muted">ضمان العزل</p>
                <p className="mt-1 text-base font-bold text-codiq-text">
                  حدود tenant داخل الخادم والبيانات
                </p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-codiq-success-soft text-codiq-success">
                <LockKeyhole className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-3 text-xs leading-6 text-codiq-text-muted">
              {engineeringFacts.invariant}
            </p>
          </article>
          <article className="rounded-[23px] border border-codiq-surface bg-codiq-surface p-5 shadow-[0_10px_24px_rgba(31,55,98,0.045)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-codiq-text-muted">دليل التغيير</p>
                <p className="mt-1 text-base font-bold text-codiq-text">PR محمي وCI تكامل حاجب</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
                <GitPullRequest className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-3 text-xs leading-6 text-codiq-text-muted">
              توجد وظيفة متصفح مرئية لكن غير حاجبة إلى حين إغلاق B-15.
            </p>
          </article>
          <article className="rounded-[23px] border border-codiq-surface bg-codiq-surface p-5 shadow-[0_10px_24px_rgba(31,55,98,0.045)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-codiq-text-muted">قرار قبل التنفيذ</p>
                <p className="mt-1 text-base font-bold text-codiq-text">لا افتراضات تشغيلية</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-codiq-warning-soft text-codiq-warning">
                <ShieldCheck className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-3 text-xs leading-6 text-codiq-text-muted">
              أي مرحلة مستقبلية تحتاج نطاقاً معتمداً، اختبارات، وموافقة صريحة قبل الدمج.
            </p>
          </article>
        </section>

        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.18fr)_minmax(360px,0.82fr)]">
          <ArchitectureMap activeLayer={activeLayer} onLayerChange={setActiveLayer} />

          <section
            aria-labelledby="gates-title"
            className="rounded-[28px] border border-codiq-surface bg-codiq-surface p-5 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-7"
          >
            <p className="text-xs font-bold tracking-[0.12em] text-codiq-accent">
              حارس التنفيذ
            </p>
            <h2
              id="gates-title"
              className="mt-1 text-xl font-bold tracking-[-0.035em] text-codiq-text"
            >
              بوابات لا تتجاوزها المنصة
            </h2>
            <p className="mt-2 text-sm leading-6 text-codiq-text-muted">
              تسلسل ثابت لكل تغيير؛ يوقف التوسع غير الموثق قبل أن يصبح ديناً تقنياً.
            </p>
            <ol className="mt-6 space-y-3">
              {engineeringGates.map((gate, index) => (
                <li
                  key={gate.id}
                  className="relative flex gap-3 rounded-2xl border border-codiq-border bg-codiq-surface-sunken p-3.5"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-codiq-surface text-xs font-extrabold text-codiq-accent shadow-sm">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-codiq-text">{gate.label}</p>
                    <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
                      {gate.detail}
                    </p>
                  </div>
                  {index < engineeringGates.length - 1 ? (
                    <span className="absolute -bottom-3 right-7 h-3 border-r border-dashed border-codiq-border-strong" />
                  ) : null}
                </li>
              ))}
            </ol>
            <div className="mt-5 rounded-2xl bg-codiq-brand-deep p-4 text-white">
              <p className="flex items-center gap-2 text-xs font-bold text-white/70">
                <Terminal className="h-4 w-4" /> قاعدة توقف فورية
              </p>
              <p className="mt-2 text-xs leading-6 text-white/90">
                مشكلة أمنية أو IDOR أو عدم اتساق قاعدة بيانات تعني التوقف والتقرير، لا إصلاحاً
                تلقائياً خارج النطاق.
              </p>
            </div>
          </section>
        </div>

        <section
          aria-labelledby="roadmap-title"
          className="mt-5 rounded-[28px] border border-codiq-surface bg-codiq-surface p-5 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-7"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-bold tracking-[0.12em] text-codiq-accent">
                خارطة التحكم
              </p>
              <h2
                id="roadmap-title"
                className="mt-1 text-xl font-bold tracking-[-0.035em] text-codiq-text"
              >
                من مرحلة 12 إلى إعلان الجاهزية
              </h2>
              <p className="mt-2 text-sm leading-6 text-codiq-text-muted">
                اختر مرحلة لقراءة التحدي والضابط والقرار الذي يمنع توسعاً غير آمن.
              </p>
            </div>
            <div
              className="inline-flex w-full rounded-2xl bg-codiq-canvas p-1 sm:w-auto"
              aria-label="تصفية المراحل"
            >
              {(["all", "product", "readiness"] as TimelineFilter[]).map((filter) => {
                const label =
                  filter === "all"
                    ? "الكل"
                    : filter === "product"
                      ? "12–17 · البناء"
                      : "18–26 · الجاهزية";
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setTimelineFilter(filter)}
                    className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold transition-colors sm:flex-none ${timelineFilter === filter ? "bg-codiq-surface text-codiq-accent shadow-sm" : "text-codiq-text-muted hover:text-codiq-text-secondary"}`}
                    aria-pressed={timelineFilter === filter}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {visibleStages.map((stage) => (
              <StageCard
                key={stage.phase}
                stage={stage}
                selected={stage.phase === activeStage.phase}
                onSelect={setActiveStage}
              />
            ))}
          </div>

          <div
            className="mt-6 rounded-[24px] border border-codiq-border-strong bg-[linear-gradient(135deg,var(--codiq-accent-soft),var(--codiq-surface))] p-5 sm:p-6"
            aria-live="polite"
          >
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-codiq-accent px-2.5 py-1 text-[11px] font-bold text-codiq-on-fill">
                    المرحلة {activeStage.phase}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${statusClasses[activeStage.status]}`}
                  >
                    {activeStage.status}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${riskClasses[activeStage.risk]}`}
                  >
                    مخاطر {activeStage.risk}
                  </span>
                </div>
                <h3 className="mt-4 text-xl font-bold text-codiq-text">{activeStage.title}</h3>
                <p className="mt-2 text-sm leading-7 text-codiq-text-secondary">
                  {activeStage.emphasis}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-codiq-accent-tint bg-codiq-surface px-4 py-2.5 text-xs font-bold text-codiq-accent transition-colors hover:bg-codiq-canvas active:scale-[0.97]"
              >
                <CircleAlert className="h-4 w-4" /> قراءة القرار والضوابط{" "}
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl bg-codiq-surface p-4">
                <p className="text-xs font-bold text-codiq-warning">التحدي التقني</p>
                <p className="mt-2 text-sm leading-6 text-codiq-text-secondary">
                  {activeStage.challenge}
                </p>
              </div>
              <div className="rounded-2xl bg-codiq-surface p-4">
                <p className="text-xs font-bold text-codiq-success">الضابط المقترح</p>
                <p className="mt-2 text-sm leading-6 text-codiq-text-secondary">
                  {activeStage.safeguard}
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {mobileOpen ? (
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-codiq-scrim/35 backdrop-blur-[1px]"
          aria-label="إغلاق التفاصيل"
        />
      ) : null}
      <aside
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto max-w-3xl rounded-t-[30px] bg-codiq-surface p-6 shadow-[0_-18px_50px_rgba(22,44,80,0.2)] transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${mobileOpen ? "translate-y-0" : "translate-y-full"}`}
        aria-label="تفاصيل البوابة المحددة"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-codiq-accent">
              بوابة المرحلة {activeStage.phase}
            </p>
            <h3 className="mt-1 text-lg font-bold text-codiq-text">{activeStage.title}</h3>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="grid h-9 w-9 place-items-center rounded-xl bg-codiq-canvas text-codiq-text-secondary"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5 rounded-2xl bg-codiq-warning-soft p-4">
          <p className="text-xs font-bold text-codiq-warning">قرار المالك المطلوب أو شرط العبور</p>
          <p className="mt-2 text-sm leading-6 text-codiq-text-secondary">{activeStage.gate}</p>
        </div>
        <p className="mt-4 text-xs leading-6 text-codiq-text-muted">
          المحتوى توثيقي لتسهيل المتابعة؛ لا يغيّر حالة أي مرحلة ولا يطلق عملية تنفيذ.
        </p>
      </aside>
    </div>
  );
}
