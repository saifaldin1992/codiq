/**
 * codiq المرحلة 19-ب — platform-staff shell. Identity and permissions come
 * exclusively from the read-only server session endpoint; the sidebar renders
 * only permitted entries from the central navigation source, and every action
 * still authorizes on the server. The sections mount the SAME components the
 * owner dashboard uses — they already call /api/platform/* and the server
 * resolves what this session may touch.
 */
import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  KeyRound,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { AccountSecurityPanel } from "@/components/AccountSecurityPanel";
import { MerchantsDirectory } from "@/components/MerchantsDirectory";
import { OrderWorkspace } from "@/components/OrderWorkspace";
import { PlatformServicesPanel } from "@/components/PlatformServicesPanel";
import { PlatformMessagesPanel } from "@/components/platform-messages/PlatformMessagesPanel";
import {
  platformStaffDashboardBase,
  platformStaffEntryPath,
  platformStaffNavEntries,
  visiblePlatformStaffEntries,
} from "@/config/platform-staff-navigation";
import { ROLE_LABELS } from "@/config/platform-permission-labels";
import { PLATFORM_STAFF_SCREENS } from "./platform-staff-screens";
import { readError } from "@/lib/read-error";
import { copyAndNotify } from "@/lib/notify";
import { signOut } from "@/lib/sign-out";

type PlatformStaffSession = {
  staff: { id: string; email: string; displayName: string };
  roleCode: "registrations_admin" | "accountant" | "supervisor";
  permissionVersion: number;
  permissions: string[];
  totpEnrolled: boolean;
};

/**
 * ق-124: the second factor is MANDATORY for platform staff — a pre-enrolment
 * session reaches only the enrolment routes, so this screen blocks the whole
 * shell until the code is confirmed. Text + copy suffices deliberately: no QR
 * library enters the bundle for a screen each member sees exactly once.
 */
function TotpEnrolmentScreen({ onEnrolled }: { onEnrolled: () => void }) {
  const [material, setMaterial] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/platform/staff/security/totp/begin", {
          method: "POST",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error(await readError(response));
        const body = await response.json();
        if (!cancelled) setMaterial({ secret: body.secret, otpauthUri: body.uri });
      } catch (error) {
        if (!cancelled) setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      const response = await fetch("/api/platform/staff/security/totp/confirm", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      if (!response.ok) throw new Error(await readError(response));
      onEnrolled();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "خطأ غير متوقع.");
    } finally {
      setBusy(false);
    }
  }

  function copyText(value: string, copied: string) {
    void copyAndNotify(value, copied);
  }

  return (
    <main className="grid min-h-screen place-items-center bg-codiq-canvas p-5">
      <div className="w-full max-w-lg rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <KeyRound className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-bold text-codiq-text">فعّل المصادقة الثنائية أولاً</h1>
        <p className="mt-2 text-sm leading-7 text-codiq-text-muted">
          عضويتك في طاقم المنصة تشترط رمزاً ثانياً مع كل دخول. أضف المفتاح أدناه إلى تطبيق مصادقة
          على هاتفك، ثم أدخل الرمز الظاهر فيه لتأكيد التفعيل — لن تصل إلى أي شاشة قبل ذلك.
        </p>
        {failure ? (
          <Notice tone="danger" className="mt-4" testId="platform-staff-totp-error">
            {failure}
          </Notice>
        ) : null}
        {material === null && !failure ? (
          <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-codiq-text-secondary">
            <LoaderCircle className="h-4 w-4 animate-spin" /> جارٍ توليد المفتاح…
          </p>
        ) : null}
        {material ? (
          <>
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl bg-codiq-surface-sunken px-4 py-3">
                <p className="mb-1 text-xs font-bold text-codiq-text-secondary">
                  المفتاح السري
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <code
                    data-testid="platform-staff-totp-secret"
                    dir="ltr"
                    className="break-all rounded-lg bg-codiq-surface px-2 py-1 font-mono text-sm font-bold tracking-wider text-codiq-text"
                  >
                    {material.secret}
                  </code>
                  <button
                    type="button"
                    data-testid="platform-staff-totp-copy-secret"
                    className="rounded-lg border border-codiq-border px-2 py-1 text-xs font-bold text-codiq-text-secondary transition hover:bg-codiq-surface"
                    onClick={() =>
                      copyText(material.secret, "نُسخ المفتاح — ألصقه في تطبيق المصادقة.")
                    }
                  >
                    نسخ
                  </button>
                </div>
              </div>
              <div className="rounded-2xl bg-codiq-surface-sunken px-4 py-3">
                <p className="mb-1 text-xs font-bold text-codiq-text-secondary">
                  رابط otpauth (للتطبيقات التي تقبل لصق الرابط)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <code
                    dir="ltr"
                    className="break-all rounded-lg bg-codiq-surface px-2 py-1 font-mono text-[11px] text-codiq-text-secondary"
                  >
                    {material.otpauthUri}
                  </code>
                  <button
                    type="button"
                    data-testid="platform-staff-totp-copy-uri"
                    className="rounded-lg border border-codiq-border px-2 py-1 text-xs font-bold text-codiq-text-secondary transition hover:bg-codiq-surface"
                    onClick={() =>
                      copyText(material.otpauthUri, "نُسخ الرابط — ألصقه في تطبيق المصادقة.")
                    }
                  >
                    نسخ
                  </button>
                </div>
              </div>
            </div>
            <form onSubmit={confirm} className="mt-5 space-y-3">
              <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
                <span>الرمز الظاهر في التطبيق الآن</span>
                <Input
                  data-testid="platform-staff-totp-code"
                  name="code"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </label>
              <Button
                type="submit"
                disabled={busy || code.trim().length === 0}
                data-testid="platform-staff-totp-confirm"
                className="h-11 w-full rounded-xl text-base"
              >
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "تأكيد التفعيل"}
              </Button>
            </form>
          </>
        ) : null}
      </div>
    </main>
  );
}

export default function PlatformStaffDashboard() {
  const [location, navigate] = useLocation();
  const [session, setSession] = useState<PlatformStaffSession | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const base = platformStaffDashboardBase;

  const loadSession = useCallback(async () => {
    const response = await fetch("/api/platform/staff/session", { credentials: "same-origin" });
    if (response.status === 401) {
      navigate("/platform/staff/login");
      return;
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      setFailure(body?.error?.message ?? "تعذر تحميل جلسة طاقم المنصة.");
      return;
    }
    setSession(body);
    setFailure(null);
  }, [navigate]);

  useEffect(() => void loadSession(), [loadSession]);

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
        <SessionCheck>جارٍ التحقق من جلسة طاقم المنصة…</SessionCheck>
      </DashboardGate>
    );
  }
  if (!session.totpEnrolled) {
    return (
      <TotpEnrolmentScreen
        onEnrolled={() => {
          setSession(null);
          void loadSession();
        }}
      />
    );
  }

  const entries = visiblePlatformStaffEntries(session.permissions);
  const section =
    location === base ? "" : location.startsWith(`${base}/`) ? location.slice(base.length + 1) : "";
  const orderRoute = location.match(/^\/platform\/staff\/dashboard\/orders(?:\/([^/]+))?$/);
  const orderSegment = orderRoute?.[1];
  const orderMode = orderRoute
    ? orderSegment === undefined
      ? { kind: "list" as const, title: "جميع الطلبات" }
      : { kind: "detail" as const, orderId: orderSegment, backPath: `${base}/orders` }
    : null;
  // Looked up over ALL entries, not the visible ones: a denied deep-link still
  // deserves its own name on the denial screen, not the home entry's.
  const activeEntry =
    platformStaffNavEntries.find(
      (entry) =>
        entry.segment !== "" &&
        (section === entry.segment || section.startsWith(`${entry.segment}/`))
    ) ?? entries[0];
  const can = (code: string) => session.permissions.includes(code);
  const screen = PLATFORM_STAFF_SCREENS[section];

  async function logout() {
    await signOut();
    navigate("/platform/staff/login");
  }

  let content: React.ReactNode;
  if (orderMode && can("orders.oversee")) {
    // ق-171: `dashboardBase` keeps a row click inside THIS shell. Without it the
    // workspace built owner-shell links, so one click moved a staff member from
    // his own shell into the owner shell.
    content = (
      <OrderWorkspace
        key={location}
        scope={{ kind: "platform", dashboardBase: base }}
        mode={orderMode}
        navigate={navigate}
      />
    );
  } else if (screen && (screen.permission === null || can(screen.permission))) {
    content = <screen.Screen />;
  } else if (section === "merchants" && can("merchants.manage")) {
    content = <MerchantsDirectory navigate={navigate} />;
  } else if (section === "services" && (can("services.manage") || can("availability.manage"))) {
    content = <PlatformServicesPanel />;
  } else if (section === "messages" && can("merchants.message")) {
    content = <PlatformMessagesPanel canModerate={can("messages.moderate")} />;
  } else if (section === "moderation" && can("messages.moderate")) {
    content = <PlatformMessagesPanel canMessage={can("merchants.message")} start="reports" />;
  } else if (section === "account/security") {
    content = <AccountSecurityPanel view="password" />;
  } else if (section === "account/sessions-devices") {
    content = <AccountSecurityPanel view="sessions" />;
  } else if (section === "") {
    content = (
      <div className="max-w-[760px] rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <p className="text-lg font-bold text-codiq-text">
          أهلاً {session.staff.displayName}
        </p>
        <p className="mt-2 max-w-md text-sm leading-7 text-codiq-text-muted">
          تعمل هذه الجلسة بدور «{ROLE_LABELS[session.roleCode]}» على منصة Codiq نفسها. تظهر في
          القائمة الجانبية العناصر المصرح بها لعضويتك، ويتحقق الخادم من كل طلب على حدة.
        </p>
        <div className="mt-5 flex flex-wrap gap-1.5" data-testid="platform-staff-permission-chips">
          {session.permissions.map((permission) => (
            <span
              key={permission}
              className="rounded-full bg-codiq-neutral-soft px-2.5 py-1 text-[11px] font-semibold text-codiq-text-secondary"
              dir="ltr"
            >
              {permission}
            </span>
          ))}
        </div>
      </div>
    );
  } else {
    content = (
      <div
        className="max-w-[760px] rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9"
        data-testid="platform-staff-denied"
      >
        <p className="text-lg font-bold text-codiq-text">
          مساحة {activeEntry?.label ?? section} غير متاحة
        </p>
        <p className="mt-2 max-w-md text-sm leading-7 text-codiq-text-muted">
          هذه الوجهة خارج صلاحيات عضويتك في المرحلة الحالية. الخادم يرفض أي طلب غير مخول بغض النظر
          عن الواجهة.
        </p>
      </div>
    );
  }

  return (
    // P27-7: the demo banner is mounted once in the Router (App.tsx) so it also
    // covers the routes that have no shell; it must not be repeated per shell.
    <DashboardFrame
      widthClass="w-[300px]"
      menu={(close) => (
        <div className="flex h-full flex-col">
          <MenuHead caption="لوحة طاقم المنصة">
            <MenuContext
              title={ROLE_LABELS[session.roleCode]}
              detail="الصلاحيات تُحسم على الخادم مع كل طلب"
            />
          </MenuHead>
          <StaffMenu
            label="تنقل لوحة طاقم المنصة"
            entries={entries}
            pathOf={platformStaffEntryPath}
            base={base}
            location={location}
            onNavigate={(path) => {
              navigate(path);
              close();
            }}
            testId="platform-staff-nav"
          />
          <MenuIdentity
            name={session.staff.displayName}
            role={ROLE_LABELS[session.roleCode]}
            testId="platform-staff-display-name"
          />
        </div>
      )}
      actions={
        <StaffActions
          badge="جلسة طاقم مقيدة بالصلاحيات"
          onLogout={() => void logout()}
          testId="platform-staff-logout"
        />
      }
    >
      <StaffHero
        eyebrow="لوحة طاقم المنصة"
        title={activeEntry?.label ?? "لوحة طاقم المنصة"}
      />
      <PageBoundary className="mx-5 py-6 sm:mx-8 lg:mx-10 lg:py-7">{content}</PageBoundary>
    </DashboardFrame>
  );
}
