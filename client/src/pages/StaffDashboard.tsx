/**
 * codiq phase 14 — staff shell. Identity and permissions come exclusively from the
 * read-only server session endpoint; the sidebar renders only permitted entries from
 * the central navigation source, and every action still authorizes on the server.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { ShieldCheck } from "lucide-react";
import { DashboardFrame, DashboardGate, MenuHead } from "@/components/dashboard-shell/frame";
import {
  MenuContext,
  MenuIdentity,
  SessionCheck,
  StaffActions,
  StaffHero,
  StaffMenu,
} from "@/components/dashboard-shell/staff-parts";
import { PageBoundary } from "@/components/ErrorBoundary";
import { Notice } from "@/components/ui/notice";
import { OrderWorkspace, type OrderStatus } from "@/components/OrderWorkspace";
import { PERMISSION_LABELS } from "@/components/StoreTeamManager";
import { AccountSecurityPanel } from "@/components/AccountSecurityPanel";
import { STORE_STAFF_SCREENS } from "./store-staff-screens";
import { TeamStoreSwitcher } from "@/components/TeamStoreSwitcher";
import { StaffSecurityScreen } from "@/components/StaffSecurityScreen";
import {
  staffDashboardBase,
  staffEntryPath,
  STAFF_ROLE_LABELS,
  visibleStaffEntries,
} from "@/config/staff-navigation";
import { signOut } from "@/lib/sign-out";

type StaffSession = {
  staff: { id: string; email: string; displayName: string };
  store: { slug: string };
  membership: { id: string; roleCode: keyof typeof ROLE_LABELS; permissionVersion: number };
  permissions: string[];
  /** Audit 14-ب: the password is still the one the merchant typed; only «الأمان» works until it changes. */
  mustChangePassword?: boolean;
};

const ROLE_LABELS = STAFF_ROLE_LABELS;

export default function StaffDashboard() {
  const [location, navigate] = useLocation();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const storeSlug = useMemo(
    () => location.match(/^\/staff\/stores\/([^/]+)\/dashboard/)?.[1] ?? "",
    [location]
  );
  const base = staffDashboardBase(storeSlug);

  const loadSession = useCallback(async () => {
    if (!storeSlug) return;
    const response = await fetch(`/api/staff/stores/${encodeURIComponent(storeSlug)}/session`, {
      credentials: "same-origin",
    });
    if (response.status === 401) {
      navigate("/staff/login");
      return;
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      setFailure(body?.error?.message ?? "تعذر تحميل جلسة الموظف.");
      return;
    }
    setSession(body);
    setFailure(null);
  }, [storeSlug, navigate]);

  useEffect(() => void loadSession(), [loadSession]);

  // Audit 14-ب: all else answers PASSWORD_CHANGE_REQUIRED; go to the screen that clears it.
  useEffect(() => {
    if (session?.mustChangePassword && storeSlug && location !== `${base}/security`)
      navigate(`${base}/security`);
  }, [session, storeSlug, location, base, navigate]);

  if (failure) {
    return (
      <DashboardGate>
        <Notice tone="danger">{failure}</Notice>
      </DashboardGate>
    );
  }
  if (!session) {
    return (
      <DashboardGate>
        <SessionCheck>جارٍ التحقق من جلسة الموظف…</SessionCheck>
      </DashboardGate>
    );
  }

  const entries = visibleStaffEntries(session.permissions, session.membership.roleCode);
  const section = location === base ? "" : (location.slice(base.length + 1).split("/")[0] ?? "");
  const orderRoute = location.match(/^\/staff\/stores\/[^/]+\/dashboard\/orders(?:\/([^/]+))?$/);
  const orderSegment = orderRoute?.[1];
  const orderFilters: Record<string, { title: string; status?: OrderStatus }> = {
    "": { title: "جميع الطلبات" },
  };
  const orderMode = orderRoute
    ? orderFilters[orderSegment ?? ""]
      ? { kind: "list" as const, ...orderFilters[orderSegment ?? ""] }
      : { kind: "detail" as const, orderId: orderSegment!, backPath: `${base}/orders` }
    : null;
  const activeEntry = entries.find((entry) => entry.segment === section) ?? entries[0];

  async function logout() {
    await signOut();
    navigate("/staff/login");
  }

  const screen = STORE_STAFF_SCREENS[section];
  const allowed = (code: string) => session.permissions.includes(code);
  let content: React.ReactNode;
  if (section === "security") {
    content = (
      <StaffSecurityScreen
        mustChangePassword={Boolean(session.mustChangePassword)}
        onPasswordChanged={() => void loadSession()}
      />
    );
  } else if (section === "sessions") {
    content = <AccountSecurityPanel view="sessions" />;
  } else if (orderMode && session.permissions.includes("orders.view")) {
    content = (
      <OrderWorkspace
        key={location}
        scope={{ kind: "merchant", storeSlug, dashboardBase: base }}
        mode={orderMode}
        navigate={navigate}
      />
    );
  } else if (screen && (screen.permission === null || allowed(screen.permission))) {
    content = screen.render(storeSlug, session.permissions);
  } else if (section === "") {
    content = (
      <div className="max-w-[760px] rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <p className="text-lg font-bold text-codiq-text">أهلاً {session.staff.displayName}</p>
        <p className="mt-2 max-w-md text-sm leading-7 text-codiq-text-muted">
          تعمل هذه الجلسة بدور «{ROLE_LABELS[session.membership.roleCode]}» داخل المتجر{" "}
          {session.store.slug} فقط. تظهر في القائمة الجانبية العناصر المصرح بها لعضويتك، ويتحقق
          الخادم من كل طلب على حدة.
        </p>
        <div className="mt-5 flex flex-wrap gap-1.5" data-testid="staff-permission-chips">
          {session.permissions.map((permission) => (
            <span
              key={permission}
              className="rounded-full bg-codiq-neutral-soft px-2.5 py-1 text-[11px] font-semibold text-codiq-text-muted"
              title={permission}
            >
              {PERMISSION_LABELS[permission as keyof typeof PERMISSION_LABELS] ?? permission}
            </span>
          ))}
        </div>
      </div>
    );
  } else {
    content = (
      <div className="max-w-[760px] rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
        <p className="text-lg font-bold text-codiq-text">
          مساحة {activeEntry?.label ?? section} غير متاحة بعد
        </p>
        <p className="mt-2 max-w-md text-sm leading-7 text-codiq-text-muted">
          هذه الوجهة إما لم تُبنَ بعد في المرحلة الحالية أو خارج صلاحيات عضويتك. الخادم يرفض أي طلب
          غير مخول بغض النظر عن الواجهة.
        </p>
      </div>
    );
  }

  return (
    // P27-7: the demo banner is mounted once, in the Router (App.tsx) — never per shell.
    <DashboardFrame
      widthClass="w-[300px]"
      menu={(close) => (
        <div className="flex h-full flex-col">
          <MenuHead caption="لوحة موظف المتجر">
            <MenuContext
              title={session.store.slug}
              detail="سياق العضوية مقيد بهذا المتجر فقط"
            >
              {session.membership.roleCode === "merchant_manager" ? (
                <TeamStoreSwitcher current={storeSlug} />
              ) : null}
            </MenuContext>
          </MenuHead>
          <StaffMenu
            label="تنقل لوحة الموظف"
            entries={entries}
            pathOf={(entry) => staffEntryPath(storeSlug, entry)}
            base={base}
            location={location}
            onNavigate={(path) => {
              navigate(path);
              close();
            }}
            testId="staff-nav"
          />
          <MenuIdentity
            name={session.staff.displayName}
            role={ROLE_LABELS[session.membership.roleCode]}
            testId="staff-display-name"
          />
        </div>
      )}
      actions={
        <StaffActions
          badge="جلسة موظف مقيدة بالعضوية"
          onLogout={() => void logout()}
          testId="staff-logout"
        />
      }
    >
      <StaffHero
        eyebrow={`لوحة الموظف ← ${session.store.slug}`}
        title={activeEntry?.label ?? "لوحة الموظف"}
      />
      <PageBoundary className="mx-5 py-6 sm:mx-8 lg:mx-10 lg:py-7">{content}</PageBoundary>
    </DashboardFrame>
  );
}
