/**
 * Design reminder — codiq phase 3: calm Samsung One UI surfaces, RTL-first hierarchy,
 * merchant-only navigation, one open primary accordion, and placeholder-only content.
 */
import {
  Archive,
  Box,
  ChevronLeft,
  CircleUserRound,
  FileText,
  Gift,
  LayoutDashboard,
  PackageSearch,
  Settings2,
  Sparkles,
  ShoppingBag,
  StoreIcon,
  UsersRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { DashboardFrame, DashboardGate } from "@/components/dashboard-shell/frame";
import { MerchantMenu } from "@/components/merchant-shell/menu";
import { PageBoundary } from "@/components/ErrorBoundary";
import { RoadmapPanel } from "@/components/RoadmapPanel";
import {
  merchantScreenFor,
  orderGroupPresentation,
  ORDER_SCREENS,
} from "@/dashboard/merchant-screens";
import { dashboardPage, type DashboardPage } from "@/dashboard/page-names";
import { MissingPage } from "@/components/dashboard-shell/missing-page";
import { MerchantHome } from "@/components/MerchantHome";
import {
  MerchantCommandPalette,
  MerchantCommandPaletteButton,
  useMerchantCommandPalette,
} from "@/components/MerchantCommandPalette";
import { MerchantStoreSwitcher } from "@/components/MerchantStoreSwitcher";
import { ProductCatalogManager } from "@/components/ProductCatalogManager";
import { OrderWorkspace } from "@/components/OrderWorkspace";
import { MerchantAvailabilityBanner } from "@/components/MerchantAvailabilityBanner";
// PG-2: the trash bin owns the activity log as its fifth tab: ONE import, both §4 screens.
// Phase 14: the sidebar consumes the central navigation source only — no local nav tree.
import {
  comingSoonLabel,
  merchantDashboardPath as dashboardPath,
  merchantNavGroups as navGroups,
  merchantRoadmap as roadmap,
  merchantRoadmapEntry as roadmapEntry,
} from "@/config/navigation";
import { MerchantTopActions } from "@/components/merchant-shell/top-actions";
import { t } from "@/i18n";
import { useStoreAttention } from "@/lib/store-attention";

function canonicalMerchantDashboardPath(location: string) {
  const scoped = location.match(/^\/merchant\/stores\/[^/]+\/dashboard(?:\/(.*))?\/?$/);
  return scoped ? (scoped[1] ? `/merchant/dashboard/${scoped[1]}` : dashboardPath) : location;
}

function merchantPathForStore(path: string, storeSlug?: string) {
  if (!storeSlug || !path.startsWith("/merchant/dashboard")) return path;
  return `/merchant/stores/${storeSlug}/dashboard${path.slice("/merchant/dashboard".length)}`;
}

const pageIndex = new Map<string, DashboardPage>([
  [dashboardPath, { label: "الرئيسية", group: "Codiq — لوحة التاجر", status: "implemented" }],
  ...navGroups.flatMap((group) =>
    group.entries.map(
      (entry) =>
        [
          entry.path,
          { label: entry.label, group: entry.context ?? group.label, status: entry.status },
        ] as const
    )
  ),
  // Scheduled destinations left the sidebar, not the index: a bookmark still lands on its screen.
  ...roadmap.map(
    (entry) => [entry.path, { label: entry.label, group: "قريباً", status: entry.status }] as const
  ),
  [
    roadmapEntry.path,
    { label: roadmapEntry.label, group: "قريباً", status: "implemented" as const },
  ],
]);

function getPagePresentation(page: { label: string; group: string; missing: boolean }) {
  if (page.missing)
    return { icon: LayoutDashboard, eyebrow: "", detail: t("notFound.body") }; // ق-380
  // The roadmap is a REAL page: the generic «هيكل تنقل» blurb would call it empty while it
  // lists fourteen destinations (ق-10).
  if (page.group === "قريباً")
    return {
      icon: Sparkles,
      eyebrow: "خارطة الطريق",
      detail: "الوجهات المجدولة التي لم تُبنَ بعد، مجموعة في مكان واحد بدل أن تتناثر داخل القوائم.",
    };
  // ق-204: home and «واجهة المتجر» are real screens; the blurb below would say «no store data».
  if (page.label === "الرئيسية")
    return {
      icon: LayoutDashboard,
      eyebrow: "اليوم",
      detail:
        "نبض متجرك اليوم مقارنة بالأمس، ومؤشراته على مدى تختاره، وآخر طلباته ورصيدك — في شاشة واحدة.",
    };
  if (page.label === "واجهة المتجر")
    return {
      icon: ShoppingBag,
      eyebrow: "واجهة المتجر",
      detail:
        "كل ما يراه زبونك ويختلف من متجر لآخر — الاسم والشعار والصور الكبيرة والإعلان والتواصل والسياسات وأقسام الرئيسية — يُحرَّر هنا ويظهر في متجرك فوراً.",
    };
  // ق-249: «الخدمات» is a real screen — the generic settings blurb below would call it structure-only.
  if (page.label === "الخدمات")
    return {
      icon: Settings2,
      eyebrow: "الخدمات والإتاحة",
      detail:
        "ما يعمل في متجرك الآن وما ينتظر — كلّ قدرةٍ بحالتها وسببها كما تقرّرها المنصّة، لا كما تخمّنها الشاشة.",
    };
  if (page.label === "التهيئة")
    return {
      icon: Settings2,
      eyebrow: "التهيئة",
      detail: "ما ينطبق على متجرك ومَن قرّره — المنصّة ثمّ خطّتك ثمّ حسابك ثمّ المتجر — ورأيك حيث لك رأي.",
    };
  if (page.label === "الدفع")
    return {
      icon: Settings2,
      eyebrow: "وسائل الدفع",
      detail:
        "شغّل ما يقبله متجرك: الدفع عند الاستلام، والتحويل إلى محفظتك؛ البوابات الإلكترونية تُربط في مرحلتها.",
    };
  // PG-2: the «الإعدادات» blurb below still says those destinations are
  // structure-only, which is no longer true for several of them and is flatly
  // false above a working trash bin (ق-10). Fixing the whole group's copy is
  // outside this mandate — see the debt register — so this page states its own.
  if (page.label === "سلة المحذوفات")
    return {
      icon: Archive,
      eyebrow: "الاستعادة والتدقيق",
      detail:
        "كل ما أزلته من هذا المتجر قابل للاستعادة حتى موعد تنقيته، ومعه سجل «من فعل ماذا» غير القابل للتعديل.",
    };
  if (page.group.includes("صفحات المتجر"))
    return {
      icon: FileText,
      eyebrow: "محتوى المتجر",
      detail:
        "هذه مساحة صفحات المتجر المحدد فقط؛ وهي منفصلة بنيويًا عن صفحات الموقع التعريفي في لوحة المالك.",
    };
  if (page.group === "المتاجر")
    return {
      icon: StoreIcon,
      eyebrow: "إدارة المتاجر",
      detail: "متاجرك في مكان واحد: أنشئ متجراً، وبدّل بينها، وأدِر كل متجر وفريقه.",
    };
  if (page.group === "الطلبات") return orderGroupPresentation(page.label);
  if (page.group === "المنتجات")
    return {
      icon: PackageSearch,
      eyebrow: "كتالوج المتجر",
      detail: "منتجات المتجر ومخزونه ومراجعاته، وما تعرضه منها في Codiq ماركت.",
    };
  if (page.group === "العملاء")
    return {
      icon: UsersRound,
      eyebrow: "عملاء المتجر",
      detail: "هذه الوجهة تخص عملاء متاجر التاجر فقط، ولا تمثل قسم عملاء عامًا للمنصة.",
    };
  if (page.group === "التسويق")
    return {
      icon: Gift,
      eyebrow: "التسويق",
      detail: "القسائم والعروض والتقارير التي تجلب الزبون وتعيده.",
    };
  if (page.group === "المتجر والمحتوى")
    return {
      icon: ShoppingBag,
      eyebrow: "واجهة المتجر",
      detail: "واجهة متجرك كما يراها الزبون، ومحتواها.",
    };
  if (page.group === "الإعدادات")
    return {
      icon: Settings2,
      eyebrow: "إعدادات التاجر",
      detail: "الدفع والتوصيل والإشعارات والتكاملات والكاشير — كل منها يُحفظ لمتجرك.",
    };
  // Phase 19-أ: «الأمان» و«الجلسات والأجهزة» صارتا شاشتين حقيقيتين، فالنص الذي
  // كان ينفي وجود أي إجراء أمني صار كاذباً (ق-10) — والباقي في المجموعة ما يزال بنية.
  if (page.group === "حسابي")
    return {
      icon: CircleUserRound,
      eyebrow: "حساب التاجر",
      detail:
        "الأمان والجلسات والأجهزة تعمل فعلياً: غيّر كلمة مرورك، وشاهد ما هو داخل إلى حسابك وأنهِ ما ليس أنت. بقية وجهات هذه المجموعة ما تزال بنية تنقل.",
    };
  return {
    icon: LayoutDashboard,
    eyebrow: "مساحة التاجر",
    detail: "من هنا تدير متجرك؛ وما لم يُبنَ بعد يقول ذلك في مكانه.",
  };
}

export default function MerchantDashboard() {
  const [location, navigate] = useLocation();
  // ق-226: this shell drew itself for ANYONE who typed the URL — the only one of
  // four that did. Nothing leaked, because every screen's own request was refused
  // by the server; what happened instead was worse to read: a signed-out merchant
  // got a full dashboard whose every card said «تعذر التحميل», and a store
  // employee or a platform owner (D-88: one cookie, five identities) landed on
  // the merchant's chrome instead of his own door. ق-171 closed exactly this for
  // the owner and the staff shells with a session probe; this is the merchant's.
  //
  // 401 → nobody is signed in · 403 → somebody else is, or this merchant is
  // suspended (ق-225) — and the one thing every one of them can do here is sign
  // in as a merchant. `mustChangePassword` (ق-218) is not a refusal: he IS the
  // merchant, and the shell owes him the one screen that lets him continue.
  const [gate, setGate] = useState<"checking" | "open">("checking");
  const securityPath = "/merchant/dashboard/account/security";
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/merchant/session", { credentials: "same-origin" });
        if (cancelled) return;
        if (response.status === 401 || response.status === 403) {
          navigate("/merchant/login");
          return;
        }
        if (response.ok) {
          const session = await response.json().catch(() => null);
          if (cancelled) return;
          if (
            session?.mustChangePassword &&
            canonicalMerchantDashboardPath(location) !== securityPath
          ) {
            navigate(
              merchantPathForStore(
                securityPath,
                location.match(/^\/merchant\/stores\/([^/]+)\/dashboard/)?.[1]
              )
            );
            return;
          }
        }
      } catch {
        /* offline or refused: the screens' own calls will say so in place */
      }
      if (!cancelled) setGate("open");
    })();
    return () => {
      cancelled = true;
    };
    // Probed once per shell mount, exactly like the owner's: a session that dies
    // mid-visit is caught by the next screen's own 401, not by polling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // MD-1: the unified search palette lives at the shell level so Ctrl/⌘+K works
  // on every merchant page, whichever layout branch renders below.
  const { open: searchOpen, setOpen: setSearchOpen } = useMerchantCommandPalette();
  const resolvedLocation = useMemo(() => canonicalMerchantDashboardPath(location), [location]);
  const storeSlug = useMemo(
    () => location.match(/^\/merchant\/stores\/([^/]+)\/dashboard/)?.[1],
    [location]
  );
  const attention = useStoreAttention(storeSlug, location); // ل-1: the top bar's counter
  const goTo = (path: string) => navigate(merchantPathForStore(path, storeSlug));
  const productMode =
    resolvedLocation === "/merchant/dashboard/products/add"
      ? "add"
      : resolvedLocation === "/merchant/dashboard/products/categories"
        ? "categories"
        : resolvedLocation === "/merchant/dashboard/products/inventory"
          ? "inventory"
          : resolvedLocation === "/merchant/dashboard/products/import-export"
            ? "import-export"
            : resolvedLocation === "/merchant/dashboard/products"
              ? "list"
              : null;
  const orderRoute = resolvedLocation.match(
    /^\/merchant\/dashboard\/orders(?:\/([^/]+))?(?:\/history)?$/
  );
  const orderSegment = orderRoute?.[1];
  // The removed status sub-menus keep their deep links: every old URL still
  // opens the orders workspace with its preset (the chips carry it in-page).
  const orderFilters: Record<
    string,
    {
      title: string;
      status?:
        | "new"
        | "processing"
        | "preparation"
        | "out_for_delivery"
        | "completed"
        | "cancelled"
        | "rejected"
        | "returned";
      preset?: "action-needed";
    }
  > = {
    "": { title: "جميع الطلبات" },
    "action-needed": { title: "طلبات بحاجة لإجراء", preset: "action-needed" },
    new: { title: "طلبات جديدة", status: "new" },
    processing: { title: "طلبات قيد المعالجة", status: "processing" },
    preparation: { title: "طلبات قيد التجهيز", status: "preparation" },
    "out-for-delivery": { title: "طلبات قيد التوصيل", status: "out_for_delivery" },
    completed: { title: "طلبات مكتملة", status: "completed" },
    cancelled: { title: "طلبات ملغاة", status: "cancelled" },
    rejected: { title: "طلبات مرفوضة", status: "rejected" },
    returned: { title: "طلبات مرتجعة", status: "returned" },
  };
  // A screen under /orders/ must be named here, or this branch reads its segment as an order id
  // (RI-1: «returns» was swallowed this way, and the CD-3 refund queue was unreachable). The
  // returned-status LIST is still one chip away inside the workspace.
  const orderMode =
    orderRoute && !ORDER_SCREENS.has(orderSegment ?? "")
      ? orderFilters[orderSegment ?? ""]
        ? { kind: "list" as const, ...orderFilters[orderSegment ?? ""] }
        : {
            kind: "detail" as const,
            orderId: orderSegment!,
            backPath: merchantPathForStore("/merchant/dashboard/orders", storeSlug),
          }
      : null;
  const currentPage = dashboardPage(pageIndex, resolvedLocation, orderMode, "لوحة التاجر");
  const comingSoon = comingSoonLabel(currentPage.status);
  const pageMeta = getPagePresentation(currentPage);
  const PageIcon = pageMeta.icon;
  // ق-226: nothing of the merchant's chrome is drawn until the probe answers.
  if (gate === "checking") {
    return (
      <DashboardGate>
        <p className="text-sm font-semibold text-codiq-text-secondary">
          جارٍ التحقق من الجلسة…
        </p>
      </DashboardGate>
    );
  }

  // P27-7: the demo banner is mounted once in the Router (App.tsx) so it also
  // covers the routes that have no shell; it must not be repeated per shell.
  const frame = {
    widthClass: "w-[328px]",
    menu: (close: () => void) => (
      <MerchantMenu
        location={resolvedLocation}
        go={goTo}
        leave={() => navigate("/merchant/login")}
        close={close}
        storeSlug={storeSlug}
        switcher={<MerchantStoreSwitcher activeStoreSlug={storeSlug} navigate={navigate} />}
      />
    ),
  };
  const palette = (
    <MerchantCommandPalette
      storeSlug={storeSlug}
      open={searchOpen}
      onOpenChange={setSearchOpen}
      navigate={navigate}
    />
  );
  const actions = (
    <>
      <MerchantTopActions counts={attention} go={goTo} />
      <MerchantCommandPaletteButton onOpen={() => setSearchOpen(true)} />
    </>
  );
  if (productMode)
    return (
      <DashboardFrame
        {...frame}
        actions={
          <>
            {actions}
            <div className="hidden items-center gap-2 rounded-full border border-codiq-border bg-codiq-surface px-3 py-1.5 text-xs font-semibold text-codiq-text-secondary sm:flex">
              <Box className="h-4 w-4 text-codiq-accent" />
              إدارة منتجات المتجر
            </div>
          </>
        }
      >
        {palette}
        <section className="relative mx-5 overflow-hidden rounded-[28px] border border-codiq-surface bg-codiq-surface px-6 py-6 shadow-[0_12px_36px_rgba(32,52,87,0.055)] sm:mx-8 sm:px-9 sm:py-7 lg:mx-10">
          <div className="relative z-10">
            <p className="text-xs font-bold text-codiq-accent">
              المنتجات ← المتجر الحالي
            </p>
            <h1 className="mt-2 text-3xl font-bold text-codiq-text">{currentPage.label}</h1>
            <p className="mt-2 text-sm leading-7 text-codiq-text-secondary">
              إدارة فعلية مقيدة بمتجر جلسة التاجر، مع حماية API وقاعدة البيانات من أي عبور بين
              المتاجر.
            </p>
          </div>
        </section>
        <PageBoundary className="mx-5 py-6 sm:mx-8 lg:mx-10 lg:py-7">
          <ProductCatalogManager storeSlug={storeSlug} mode={productMode} />
        </PageBoundary>
      </DashboardFrame>
    );
  return (
    <DashboardFrame {...frame} actions={actions}>
      {palette}
      <section className="relative mx-5 overflow-hidden rounded-[28px] border border-codiq-surface bg-codiq-surface px-6 py-6 shadow-[0_12px_36px_rgba(32,52,87,0.055)] sm:mx-8 sm:px-9 sm:py-7 lg:mx-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_92%_28%,rgba(30,111,219,0.12),transparent_27%),radial-gradient(circle_at_78%_90%,rgba(111,106,255,0.08),transparent_23%)]" />
        <div className="relative z-10 flex max-w-3xl items-start gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft shadow-[0_8px_18px_rgba(30,111,219,0.11)]">
            <PageIcon className="h-5 w-5" />
          </div>
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-codiq-text-muted">
              <span>{currentPage.group}</span>
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="text-codiq-accent">{currentPage.label}</span>
            </div>
            <h1 className="text-3xl font-bold tracking-[-0.04em] text-codiq-text sm:text-[34px]">
              {currentPage.label}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-7 text-codiq-text-secondary">
              {pageMeta.detail}
            </p>
          </div>
        </div>
        <div className="absolute bottom-0 right-0 h-2/3 w-1.5 rounded-tl-full bg-codiq-accent/80" />
      </section>
      {/* ق-250: what the platform has to tell him sits above every screen, and leaves by itself. */}
      <MerchantAvailabilityBanner storeSlug={storeSlug} />
      <PageBoundary className="mx-5 py-6 sm:mx-8 lg:mx-10 lg:py-7">
        {orderMode ? (
          <OrderWorkspace
            key={resolvedLocation}
            scope={{ kind: "merchant", storeSlug: storeSlug ?? "" }}
            mode={orderMode}
            navigate={navigate}
          />
        ) : resolvedLocation === dashboardPath ? (
          <MerchantHome storeSlug={storeSlug} navigate={navigate} />
        ) : currentPage.missing ? (
          <MissingPage goHome={() => goTo(dashboardPath)} />
        ) : resolvedLocation === roadmapEntry.path ? (
          <RoadmapPanel entries={roadmap} />
        ) : (
          (merchantScreenFor(resolvedLocation, { storeSlug, navigate }) ?? (
            <div className="grid max-w-[1030px] gap-5 xl:grid-cols-[minmax(0,1fr)_260px]">
              <div className="overflow-hidden rounded-[26px] border border-codiq-surface bg-codiq-surface shadow-[0_16px_44px_rgba(31,55,98,0.055)]">
                <div className="flex items-start gap-5 p-7 sm:p-9">
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-[19px] bg-codiq-accent-soft text-codiq-accent-on-soft">
                    <PageIcon className="h-7 w-7" strokeWidth={1.5} />
                  </div>
                  <div>
                    <p className="text-xs font-bold tracking-wide text-codiq-accent">
                      {pageMeta.eyebrow}
                    </p>
                    <p className="mt-2 text-xl font-bold text-codiq-text">
                      {`مساحة ${currentPage.label} قادمة ضمن الخطة`}
                    </p>
                    <p className="mt-2 max-w-xl text-sm leading-7 text-codiq-text-muted">
                      {`هذه الوظيفة مجدولة بدقة ضمن خارطة الطريق المعتمدة وستُبنى في موعدها (${comingSoon}). لا توجد بيانات أو أزرار تشغيلية هنا قبل ذلك.`}
                    </p>
                    <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-codiq-neutral-soft px-3 py-1.5 text-xs font-semibold text-codiq-text-muted">
                      <FileText className="h-3.5 w-3.5" /> {comingSoon ?? "قيد البناء"}
                    </div>
                  </div>
                </div>
              </div>
              <aside className="rounded-[24px] border border-codiq-border bg-codiq-surface-sunken p-5">
                <p className="text-sm font-bold text-codiq-text">حالة المساحة</p>
                <div className="mt-4 space-y-3">
                  <div className="rounded-2xl bg-codiq-surface px-3.5 py-3 shadow-sm">
                    <p className="text-[11px] font-semibold text-codiq-text-muted">السياق</p>
                    <p className="mt-1 text-sm font-bold text-codiq-text">{currentPage.group}</p>
                  </div>
                  <div className="rounded-2xl bg-codiq-surface px-3.5 py-3 shadow-sm">
                    <p className="text-[11px] font-semibold text-codiq-text-muted">الوصول</p>
                    <p className="mt-1 text-sm font-bold text-codiq-text-secondary">
                      {comingSoon ? "مجدولة" : "هيكل فقط"}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-dashed border-codiq-border-strong px-3.5 py-3 text-xs leading-6 text-codiq-text-muted">
                    {comingSoon
                      ? `الوجهة تُفتح فعلياً ضمن ${comingSoon.replace("قريباً — ", "")}.`
                      : "لا توجد بيانات متجر أو إجراءات متاحة في هذه المرحلة."}
                  </div>
                </div>
              </aside>
            </div>
          ))
        )}
      </PageBoundary>
    </DashboardFrame>
  );
}
