/**
 * Design reminder — codiq phase 3: calm Samsung One UI surfaces, RTL-first hierarchy,
 * merchant-only navigation, one open primary accordion, and placeholder-only content.
 */
import "@/i18n/for-merchant"; // first: its words
import type { OrderListPreset } from "@/lib/order-list-preset";
import { Box, FileText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { DashboardFrame, DashboardGate } from "@/components/dashboard-shell/frame";
import { MerchantMenu } from "@/components/merchant-shell/menu";
import { PageBoundary } from "@/components/ErrorBoundary";
import {
  merchantScreenFor,
  orderGroupPresentation,
  ORDER_SCREENS,
} from "@/dashboard/merchant-screens";
import { dashboardPage, type DashboardPage } from "@/dashboard/page-names";
import { MissingPage } from "@/components/dashboard-shell/missing-page";
import { PageHead } from "@/components/dashboard-shell/page-head";
import { MerchantHome } from "@/components/MerchantHome";
import {
  MerchantCommandPalette,
  useMerchantCommandPalette,
} from "@/components/MerchantCommandPalette";
import { MerchantStoreSwitcher } from "@/components/MerchantStoreSwitcher";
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
import { SearchButton } from "@/components/merchant-shell/search-button";
import { MerchantTopActions } from "@/components/merchant-shell/top-actions";
import { t } from "@/i18n";
import { useStoreAttention } from "@/lib/store-attention";
import { IconTile } from "@/components/ui/icon-tile";
import { sectionIcon } from "@/components/ui/section-icon";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { exchange } from "@/lib/net";
import { ProductCatalogManager, RoadmapPanel } from "@/dashboard/merchant-panels";
import { OrderWorkspace } from "@/dashboard/shell-panels";

function canonicalMerchantDashboardPath(location: string) {
  const scoped = location.match(/^\/merchant\/stores\/[^/]+\/dashboard(?:\/(.*))?\/?$/);
  return scoped ? (scoped[1] ? `/merchant/dashboard/${scoped[1]}` : dashboardPath) : location;
}

function merchantPathForStore(path: string, storeSlug?: string) {
  if (!storeSlug || !path.startsWith("/merchant/dashboard")) return path;
  return `/merchant/stores/${storeSlug}/dashboard${path.slice("/merchant/dashboard".length)}`;
}

/** Opened for one amount: their head is small on a phone (ق-457), as an order's is (ق-471). */
const MONEY_PAGES = new Set([
  dashboardPath,
  `${dashboardPath}/orders/delivery`,
  `${dashboardPath}/orders/settlements`,
]);
const HEAD_LIGHT = {
  backgroundImage:
    "radial-gradient(circle at 92% 28%, color-mix(in srgb, var(--codiq-accent-fill) 12%, transparent), transparent 27%)",
};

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

const ICONS = {
  gearSix: sectionIcon("gear-six"),
  house: sectionIcon("house"),
  megaphone: sectionIcon("megaphone"),
  package: sectionIcon("package"),
  sparkle: sectionIcon("sparkle"),
  storefront: sectionIcon("storefront"),
  trash: sectionIcon("trash"),
  userCircle: sectionIcon("user-circle"),
  usersThree: sectionIcon("users-three"),
};

function getPagePresentation(page: { label: string; group: string; missing: boolean }) {
  // ق-380
  if (page.missing) return { icon: ICONS.house, eyebrow: "", detail: t("notFound.body") };
  // The roadmap is a REAL page: the generic «هيكل تنقل» blurb would call it empty while it
  // lists fourteen destinations (ق-10).
  if (page.group === "قريباً")
    return {
      icon: ICONS.sparkle,
      eyebrow: "خارطة الطريق",
      detail: "الوجهات المجدولة التي لم تُبنَ بعد، مجموعة في مكان واحد بدل أن تتناثر داخل القوائم.",
    };
  // ق-204: home and «واجهة المتجر» are real screens; the blurb below would say «no store data».
  if (page.label === "الرئيسية")
    return {
      icon: ICONS.house,
      eyebrow: "اليوم",
      detail:
        "نبض متجرك اليوم مقارنة بالأمس، ومؤشراته على مدى تختاره، وآخر طلباته ورصيدك — في شاشة واحدة.",
    };
  if (page.label === "واجهة المتجر")
    return {
      icon: ICONS.storefront,
      eyebrow: "واجهة المتجر",
      detail:
        "كل ما يراه زبونك ويختلف من متجر لآخر — الاسم والشعار والصور الكبيرة والإعلان والتواصل والسياسات وأقسام الرئيسية — يُحرَّر هنا ويظهر في متجرك فوراً.",
    };
  // ق-249: «الخدمات» is a real screen — the generic settings blurb below would call it structure-only.
  if (page.label === "الخدمات")
    return {
      icon: ICONS.gearSix,
      eyebrow: "الخدمات والإتاحة",
      detail:
        "ما يعمل في متجرك الآن وما ينتظر — كلّ قدرةٍ بحالتها وسببها كما تقرّرها المنصّة، لا كما تخمّنها الشاشة.",
    };
  if (page.label === "التهيئة")
    return {
      icon: ICONS.gearSix,
      eyebrow: "التهيئة",
      detail: "ما ينطبق على متجرك ومَن قرّره — المنصّة ثمّ خطّتك ثمّ حسابك ثمّ المتجر — ورأيك حيث لك رأي.",
    };
  if (page.label === "الدفع")
    return {
      icon: ICONS.gearSix,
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
      icon: ICONS.trash,
      eyebrow: "الاستعادة والتدقيق",
      detail:
        "كل ما أزلته من هذا المتجر قابل للاستعادة حتى موعد تنقيته، ومعه سجل «من فعل ماذا» غير القابل للتعديل.",
    };
  if (page.group.includes("صفحات المتجر"))
    return {
      icon: ICONS.storefront,
      eyebrow: "محتوى المتجر",
      detail:
        "هذه مساحة صفحات المتجر المحدد فقط؛ وهي منفصلة بنيويًا عن صفحات الموقع التعريفي في لوحة المالك.",
    };
  if (page.group === "المتاجر")
    return {
      icon: ICONS.storefront,
      eyebrow: "إدارة المتاجر",
      detail: "متاجرك في مكان واحد: أنشئ متجراً، وبدّل بينها، وأدِر كل متجر وفريقه.",
    };
  if (page.group === "الطلبات") return orderGroupPresentation(page.label);
  if (page.group === "المنتجات")
    return {
      icon: ICONS.package,
      eyebrow: "كتالوج المتجر",
      detail: "منتجات المتجر ومخزونه ومراجعاته، وما تعرضه منها في Codiq ماركت.",
    };
  if (page.group === "العملاء")
    return {
      icon: ICONS.usersThree,
      eyebrow: "عملاء المتجر",
      detail: "هذه الوجهة تخص عملاء متاجر التاجر فقط، ولا تمثل قسم عملاء عامًا للمنصة.",
    };
  if (page.group === "التسويق")
    return {
      icon: ICONS.megaphone,
      eyebrow: "التسويق",
      detail: "القسائم والعروض والتقارير التي تجلب الزبون وتعيده.",
    };
  if (page.group === "المتجر والمحتوى")
    return {
      icon: ICONS.storefront,
      eyebrow: "واجهة المتجر",
      detail: "واجهة متجرك كما يراها الزبون، ومحتواها.",
    };
  if (page.group === "الإعدادات")
    return {
      icon: ICONS.gearSix,
      eyebrow: "إعدادات التاجر",
      detail: "الدفع والتوصيل والإشعارات والتكاملات والكاشير — كل منها يُحفظ لمتجرك.",
    };
  // Phase 19-أ: «الأمان» و«الجلسات والأجهزة» صارتا شاشتين حقيقيتين، فالنص الذي
  // كان ينفي وجود أي إجراء أمني صار كاذباً (ق-10) — والباقي في المجموعة ما يزال بنية.
  if (page.group === "حسابي")
    return {
      icon: ICONS.userCircle,
      eyebrow: "حساب التاجر",
      detail:
        "الأمان والجلسات والأجهزة تعمل فعلياً: غيّر كلمة مرورك، وشاهد ما هو داخل إلى حسابك وأنهِ ما ليس أنت. بقية وجهات هذه المجموعة ما تزال بنية تنقل.",
    };
  return {
    icon: ICONS.house,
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
      // offline: null — the screens' own calls will say so in place
      const answer = await exchange<{ mustChangePassword?: boolean } | null>(
        "/api/merchant/session",
        { background: true }
      ).catch(() => null);
      if (cancelled) return;
      if (answer?.status === 401 || answer?.status === 403) return navigate("/merchant/login");
      const elsewhere = canonicalMerchantDashboardPath(location) !== securityPath;
      if (answer?.ok && answer.payload?.mustChangePassword && elsewhere) {
        const slug = location.match(/^\/merchant\/stores\/([^/]+)\/dashboard/)?.[1];
        return navigate(merchantPathForStore(securityPath, slug));
      }
      setGate("open");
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
  // Every old link still opens the orders with its own view (the chips carry it in-page).
  const orderFilters: Record<string, OrderListPreset> = {
    "": { title: "جميع الطلبات" },
    "action-needed": { title: "طلبات بحاجة لإجراء", preset: "action-needed" },
    unconfirmed: { title: t("shell.attention.unconfirmed"), preset: "unconfirmed" },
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
        <p className="text-sm font-semibold text-codiq-text-secondary">جارٍ التحقق من الجلسة…</p>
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
      <SearchButton onOpen={() => setSearchOpen(true)} />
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
        <Card as="section" look="xl" className="relative mx-5 overflow-hidden sm:mx-8 lg:mx-10">
          <div className="relative z-10">
            <p className="text-xs font-bold text-codiq-accent">المنتجات ← المتجر الحالي</p>
            <h1 className="mt-2 text-3xl font-bold text-codiq-text">{currentPage.label}</h1>
            <p className="mt-2 text-sm leading-7 text-codiq-text-secondary">
              إدارة فعلية مقيدة بمتجر جلسة التاجر، مع حماية API وقاعدة البيانات من أي عبور بين
              المتاجر.
            </p>
          </div>
        </Card>
        <PageBoundary className="mx-5 py-6 sm:mx-8 lg:mx-10 lg:py-7">
          <ProductCatalogManager storeSlug={storeSlug} mode={productMode} />
        </PageBoundary>
      </DashboardFrame>
    );
  return (
    <DashboardFrame {...frame} actions={actions}>
      {palette}
      <PageHead
        page={currentPage}
        detail={pageMeta.detail}
        icon={PageIcon}
        background={HEAD_LIGHT}
        small={orderMode !== null || MONEY_PAGES.has(resolvedLocation)}
      />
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
              <div className="overflow-hidden rounded-[26px] border border-codiq-surface bg-codiq-surface shadow-[0_16px_44px_color-mix(in_srgb,var(--codiq-shade)_5.5%,transparent)]">
                <div className="flex items-start gap-5 p-7 sm:p-9">
                  <IconTile icon={PageIcon} size="lg" />
                  <div>
                    <p className="text-xs font-bold tracking-wide text-codiq-accent">
                      {pageMeta.eyebrow}
                    </p>
                    <p className="mt-2 font-display text-xl font-extrabold text-codiq-text">
                      {`مساحة ${currentPage.label} قادمة ضمن الخطة`}
                    </p>
                    <p className="mt-2 max-w-xl text-sm leading-7 text-codiq-text-muted">
                      {t("shell.notBuilt")}
                    </p>
                    <Badge tone="neutral" size="lg" className="mt-6">
                      <FileText className="h-3.5 w-3.5" /> {comingSoon ?? "قيد البناء"}
                    </Badge>
                  </div>
                </div>
              </div>
              <aside className="rounded-[24px] border border-codiq-border bg-codiq-surface-sunken p-5">
                <p className="text-sm font-bold text-codiq-text">حالة المساحة</p>
                <div className="mt-4 space-y-3">
                  <Card look="sm soft">
                    <p className="text-[11px] font-semibold text-codiq-text-muted">السياق</p>
                    <p className="mt-1 text-sm font-bold text-codiq-text">{currentPage.group}</p>
                  </Card>
                  <Card look="sm soft">
                    <p className="text-[11px] font-semibold text-codiq-text-muted">الوصول</p>
                    <p className="mt-1 text-sm font-bold text-codiq-text-secondary">
                      {comingSoon ? "مجدولة" : "هيكل فقط"}
                    </p>
                  </Card>
                  <div className="rounded-2xl border border-dashed border-codiq-border-strong px-3.5 py-3 text-xs leading-6 text-codiq-text-muted">
                    {comingSoon
                      ? t("shell.notBuilt")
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
