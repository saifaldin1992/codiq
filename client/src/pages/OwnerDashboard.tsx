/**
 * Design reminder — codiq phase 2: calm Samsung One UI surfaces, RTL-first hierarchy,
 * one open primary accordion section, and placeholder-only content with no real data.
 */
import {
  BadgeCheck,
  ChevronLeft,
  FileText,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { AccountSecurityPanel } from "@/components/AccountSecurityPanel";
import { OwnerEmailCard, OwnerTotpCard } from "@/components/OwnerAccountPanels";
import { DashboardFrame, DashboardGate, MenuHead } from "@/components/dashboard-shell/frame";
import { NavGroups } from "@/components/dashboard-shell/nav-groups";
import { MenuIdentity } from "@/components/dashboard-shell/staff-parts";
import { PageBoundary } from "@/components/ErrorBoundary";
import { signOut } from "@/lib/sign-out";
import { ManualMerchantForm } from "@/components/ManualMerchantForm";
import { OrderWorkspace } from "@/components/OrderWorkspace";
import { MerchantsDirectory } from "@/components/MerchantsDirectory";
import { OwnerHome } from "@/components/OwnerHome";
import { PlatformSettingsPanel } from "@/components/PlatformSettingsPanel";
import { OWNER_WIRED_PAGES } from "./owner-wired-pages";
import { OWNER_SCREENS } from "./owner-screens";
// Phase 14: the sidebar consumes the central navigation source only — no local nav tree.
import {
  comingSoonLabel,
  ownerDashboardPath as dashboardPath,
  ownerNavGroups as navGroups,
  ownerPrimaryEntry as primaryEntry,
  type NavEntryStatus,
} from "@/config/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";

const pageIndex = new Map<string, { label: string; group: string; status: NavEntryStatus }>([
  [primaryEntry.path, { label: primaryEntry.label, group: "Codiq", status: primaryEntry.status }],
  ...navGroups.flatMap((group) =>
    group.entries.map(
      (entry) =>
        [entry.path, { label: entry.label, group: group.label, status: entry.status }] as const
    )
  ),
]);

const SIGN_OUT = "/platform/dashboard/account/sign-out";

function OwnerMenu(props: {
  location: string;
  navigate: (path: string) => void;
  close: () => void;
}) {
  // «تسجيل الخروج» is an act, not a page: the entry has a path and no destination.
  const go = (path: string) => {
    if (path === SIGN_OUT) void signOut().then(() => props.navigate("/platform/login"));
    else props.navigate(path);
    props.close();
  };
  return (
    <div className="flex h-full flex-col">
      <MenuHead caption="لوحة مالك المنصة" aside={<ThemeToggle className="mr-auto" />} />
      <NavGroups
        label="التنقل الرئيسي"
        home={primaryEntry}
        groups={navGroups}
        location={props.location}
        onNavigate={go}
      />
      <MenuIdentity name="مالك المنصة" role="وصول كامل للمنصة" />
    </div>
  );
}

export default function OwnerDashboard() {
  const [location, navigate] = useLocation();
  // ق-171: this shell drew itself for ANYONE who typed the URL. Every screen's
  // own request was refused by the server, so nothing leaked — but a staff
  // member landed on the owner's chrome, and a signed-out visitor on an empty
  // dashboard instead of the login page. The staff shell has always probed its
  // session first; this is the same probe with the owner's own account route.
  // 401 → nobody is signed in; 403 → somebody else is (D-88: one cookie, five
  // identities — a merchant or a store employee as easily as staff), and the
  // only thing every one of them can do here is sign in as the owner.
  const [gate, setGate] = useState<"checking" | "open">("checking");
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/platform/security/account", {
          credentials: "same-origin",
        });
        // only its status is read; the body is drained, or the connection stays held open
        await response.arrayBuffer().catch(() => undefined);
        if (cancelled) return;
        if (response.status === 401 || response.status === 403) {
          navigate("/platform/login");
          return;
        }
      } catch {
        /* offline or refused: the screens' own calls will say so in place */
      }
      if (!cancelled) setGate("open");
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);
  const currentPage = useMemo(
    () =>
      pageIndex.get(location) ?? {
        label: "صفحة تجريبية",
        group: "لوحة المالك",
        status: "implemented" as NavEntryStatus,
      },
    [location]
  );
  const comingSoon = comingSoonLabel(currentPage.status);
  const isManualMerchantPage = location === "/platform/dashboard/merchants/add";
  const orderRoute = location.match(/^\/platform\/dashboard\/orders(?:\/([^/]+))?(?:\/history)?$/);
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
        | "returned";
      preset?: "action-needed";
    }
  > = {
    "": { title: "جميع الطلبات" },
    "action-needed": { title: "طلبات بحاجة لإجراء", preset: "action-needed" },
    processing: { title: "طلبات قيد المعالجة", status: "processing" },
    fulfillment: { title: "طلبات قيد التنفيذ", status: "preparation" },
    "out-for-delivery": { title: "طلبات قيد التوصيل", status: "out_for_delivery" },
    completed: { title: "طلبات مكتملة", status: "completed" },
    cancelled: { title: "طلبات ملغاة", status: "cancelled" },
    returned: { title: "طلبات مرتجعة", status: "returned" },
    returns: { title: "طلبات مرتجعة", status: "returned" },
  };
  const orderMode =
    orderRoute && orderSegment !== "delivery" && orderSegment !== "reports"
      ? orderFilters[orderSegment ?? ""]
        ? { kind: "list" as const, ...orderFilters[orderSegment ?? ""] }
        : {
            kind: "detail" as const,
            orderId: orderSegment!,
            backPath: "/platform/dashboard/orders",
          }
      : null;
  const wiredPage = location === dashboardPath || OWNER_WIRED_PAGES.has(location);
  const SimpleScreen = OWNER_SCREENS[location];

  if (gate === "checking") {
    return (
      <DashboardGate>
        <p className="text-sm font-semibold text-codiq-text-secondary">
          جارٍ التحقق من الجلسة…
        </p>
      </DashboardGate>
    );
  }

  return (
    <DashboardFrame
      widthClass="w-[310px]"
      menu={(close) => <OwnerMenu location={location} navigate={navigate} close={close} />}
      actions={
        <div className="flex items-center gap-2 rounded-full bg-codiq-surface px-3 py-1.5 text-xs font-semibold text-codiq-text-muted shadow-sm">
          <BadgeCheck className="h-4 w-4 text-codiq-accent" /> منصة Codiq
        </div>
      }
    >
        <section
          className="relative mx-5 overflow-hidden rounded-[28px] bg-codiq-surface px-6 py-7 shadow-[0_12px_36px_rgba(32,52,87,0.055)] sm:mx-8 sm:px-9 sm:py-9 lg:mx-10"
          style={{
            backgroundImage: "linear-gradient(110deg, var(--codiq-surface) 40%, var(--codiq-accent-soft))",
          }}
        >
          <div className="relative z-10 max-w-xl">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-codiq-text-muted">
              <span>{currentPage.group}</span>
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="text-codiq-accent">{currentPage.label}</span>
            </div>
            <h1 className="text-3xl font-bold tracking-[-0.04em] text-codiq-text sm:text-[34px]">
              {currentPage.label}
            </h1>
            <p className="mt-3 max-w-md text-sm leading-7 text-codiq-text-secondary">
              {isManualMerchantPage
                ? "إنشاء يدوي فعلي مقيد بجلسة مالك المنصة، وينشئ التاجر النشط ومتجره الأول ضمن معاملة واحدة."
                : orderMode
                  ? "إشراف عالمي للقراءة فقط على طلبات المتاجر، من دون أي إجراء لتغيير الحالة."
                  : comingSoon
                    ? `هذه الوجهة مجدولة ضمن خارطة الطريق المعتمدة — ${comingSoon}.`
                    : wiredPage
                      ? "صفحة فعلية تقرأ من الخادم مباشرة ضمن حدود جلسة مالك المنصة."
                      : "هيكل تنقل المرحلة الثانية للوحة مالك المنصة. هذه الصفحة تجريبية ولا تعرض بيانات تشغيلية أو إجراءات فعلية."}
            </p>
          </div>
          <div className="absolute bottom-0 right-0 h-2/3 w-1.5 rounded-tl-full bg-codiq-accent/80" />
        </section>

        <PageBoundary className="mx-5 py-7 sm:mx-8 lg:mx-10 lg:py-8">
          {/* P27-11 (ق-99) — the logo panel is gone, and the space it took goes to
              CONTENT rather than to emptiness, which is the acceptance criterion.

              It was never only decoration: every real owner screen — the merchant
              directory, the finance centre, the plans manager — was rendering
              inside a 760px card with 255px of it spent on a logo, so each one had
              about 505px to work with. The merchant dashboard has never done this;
              its real screens render at full width and only its PLACEHOLDER keeps a
              card. The owner dashboard now matches it. */}
          {orderMode ? (
            <OrderWorkspace
              key={location}
              scope={{ kind: "platform" }}
              mode={orderMode}
              navigate={navigate}
            />
          ) : location === dashboardPath ? (
            <OwnerHome navigate={navigate} />
          ) : SimpleScreen ? (
            <SimpleScreen />
          ) : location === "/platform/dashboard/merchants" ? (
            <MerchantsDirectory navigate={navigate} />
          ) : location === "/platform/dashboard/platform-settings" ? (
            <PlatformSettingsPanel navigate={navigate} />
          ) : location === "/platform/dashboard/account/security" ? (
            /* PC-1, then PS-2: «الأمان» is the acts a man performs on his own
               identity, in one place. The password card is the 19-أ component,
               reused rather than rebuilt.

               THE SECOND FACTOR COMES FIRST, and PC-1's ordering note is
               superseded: the email and password cards are maintenance he may
               never need, while ق-124 owes an OUTSTANDING act on a fresh
               account — and its card was missing from this page entirely from
               19-أ until PS-2, which is how a mandatory factor stayed
               impossible to turn on. First position is the correction. */
            <div className="space-y-4">
              <OwnerTotpCard />
              <OwnerEmailCard />
              <AccountSecurityPanel view="password" />
            </div>
          ) : location === "/platform/dashboard/account/sessions-devices" ? (
            <AccountSecurityPanel view="sessions" />
          ) : isManualMerchantPage ? (
            <div className="max-w-[760px] rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
              <p className="mb-2 text-xs font-bold tracking-wide text-codiq-accent">
                إضافة يدوية آمنة
              </p>
              <h2 className="mb-5 text-xl font-bold text-codiq-text">
                إنشاء تاجر نشط ومتجره الأول
              </h2>
              <ManualMerchantForm />
            </div>
          ) : (
            <div className="max-w-[760px] rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
                <Sparkles className="h-5 w-5" />
              </div>
              <p className="text-lg font-bold text-codiq-text">
                {comingSoon
                  ? `مساحة ${currentPage.label} قادمة ضمن الخطة`
                  : `مساحة ${currentPage.label} جاهزة للربط لاحقًا`}
              </p>
              <p className="mt-2 max-w-sm text-sm leading-7 text-codiq-text-muted">
                {comingSoon
                  ? `هذه الوظيفة مجدولة بدقة ضمن خارطة الطريق المعتمدة وستُبنى في موعدها (${comingSoon}). لا توجد بيانات أو أزرار تشغيلية هنا قبل ذلك.`
                  : "الغرض من هذه المرحلة هو التحقق من هيكل التنقل وسلامة الوصول إلى الصفحة فقط. لا توجد بيانات حقيقية أو أزرار تشغيلية في هذه الشاشة."}
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-codiq-neutral-soft px-3 py-1.5 text-xs font-semibold text-codiq-text-muted">
                <FileText className="h-3.5 w-3.5" /> {comingSoon ?? "قيد البناء"}
              </div>
            </div>
          )}
        </PageBoundary>
    </DashboardFrame>
  );
}
