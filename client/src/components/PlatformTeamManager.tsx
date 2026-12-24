/**
 * codiq المرحلة 19-ب — طاقم المنصة. Every action calls the server team API;
 * the UI never computes authorization locally. Mirrors StoreTeamManager's
 * structure, not its classes: this file is born on var(--codiq-*) tokens.
 */
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { t } from "@/i18n";
import { useCallback, useEffect, useState } from "react";
import { KeyRound, LoaderCircle, ScrollText, UserMinus, UserPlus, UsersRound } from "lucide-react";
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import {
  PermissionOverridesEditor,
  teamApi as api,
  teamErrorText,
  type PermissionOverride,
} from "@/components/TeamShared";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { PasswordInputWithMeter } from "@/components/ui/password-input-with-meter";
import { Notice } from "@/components/ui/notice";
import {
  PERMISSION_LABELS,
  ROLE_LABELS,
  type PlatformPermissionCode,
} from "@/config/platform-permission-labels";
import { arPlatformAudit } from "@/i18n/ar-platform-audit";
import type { PlatformAuditAction } from "@shared/platform/audit-actions";
import { dateTimeFormat as when } from "@/lib/locale";
import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/section-label";
import { Badge } from "@/components/ui/badge";
import { SelectField } from "@/components/ui/field";
import { LoginLinkRow } from "./team/LoginLinkRow";
import { LoadingLine } from "@/components/ui/loading-line";

const SUSPENDED = "border-dashed border-codiq-danger-border bg-codiq-danger-soft";

type StaffMember = {
  id: string;
  email: string;
  displayName: string;
  roleCode: "registrations_admin" | "accountant" | "supervisor";
  isActive: boolean;
  permissionVersion: number;
  overrides: PermissionOverride[];
  permissions: string[];
  totpEnrolled: boolean;
};
type AuditEvent = {
  id: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  action: PlatformAuditAction;
  actorKind: string;
  actorId: string | null;
  actorLabel: string;
  metadata: unknown;
  createdAt: string;
};

const PERMISSION_CODES = Object.keys(PERMISSION_LABELS) as PlatformPermissionCode[];
const ACTOR_LABELS: Record<string, string> = {
  platform_owner: "مالك المنصة",
  platform_staff: "طاقم المنصة",
};

const errorText = (error: unknown) =>
  teamErrorText(error, {
    PLATFORM_PERMISSION_DENIED: "لا تملك صلاحية إدارة طاقم المنصة.",
  });

function formatWhen(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "—" : when.format(parsed);
}

export function AuditTimeline() {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadPage = useCallback(async (after: string | null) => {
    setBusy(true);
    setFailure(null);
    try {
      const result = await api<{ events: AuditEvent[]; nextCursor: string | null }>(
        `/api/platform/audit-events?limit=30${after ? `&cursor=${encodeURIComponent(after)}` : ""}`
      );
      setEvents((previous) => (after ? (previous ?? []).concat(result.events) : result.events));
      setCursor(result.nextCursor);
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(null);
  }, [loadPage]);

  return (
    <Card look="xl">
      <SectionLabel icon={ScrollText} className="mb-2">سجلّ الحركات</SectionLabel>
      <h2 className="mb-1 text-xl font-bold text-codiq-text">من فعل ماذا، وعلى أي كيان</h2>
      <p className="mb-6 text-sm leading-7 text-codiq-text-muted">
        سجل إلحاقي لا يُعدَّل ولا يُحذف — كل إجراء لمالك المنصة أو لعضو من الطاقم يُقيَّد هنا لحظة
        وقوعه.
      </p>
      <Notice tone="danger" className="mb-4">{failure}</Notice>
      {events === null && !failure ? (
        <LoadingLine />
      ) : null}
      {events?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">لا أحداث بعد.</p>
      ) : null}
      <ul className="space-y-3" data-testid="platform-audit-list">
        {events?.map((event) => (
          <li key={event.id} className="rounded-2xl border border-codiq-border px-4 py-3">
            <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-codiq-text">
              <span>{arPlatformAudit[event.action] ?? event.action}</span>
              <Badge tone="neutral" size="sm">{event.entityLabel || event.entityType}</Badge>
            </p>
            <p className="mt-1 text-xs text-codiq-text-muted">
              بواسطة {event.actorLabel || ACTOR_LABELS[event.actorKind] || event.actorKind}
              {event.actorLabel
                ? ` (${ACTOR_LABELS[event.actorKind] ?? event.actorKind})`
                : ""} · {formatWhen(event.createdAt)}
            </p>
          </li>
        ))}
      </ul>
      <LoadMoreButton
        cursor={cursor}
        busy={busy}
        onLoad={(after) => void loadPage(after)}
        testId="platform-audit-more"
      />
    </Card>
  );
}

export function PlatformTeamManager() {
  const [team, setTeam] = useState<StaffMember[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const teamUrl = "/api/platform/staff/team";

  const load = useCallback(async () => {
    try {
      const result = await api<{ team: StaffMember[] }>(teamUrl);
      setTeam(result.team);
      setFailure(null);
    } catch (error) {
      setTeam(null);
      setFailure(errorText(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<void>, successNotice: string) {
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      await action();
      setNotice(successNotice);
      await load();
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  /** Both end the member's sessions at once: asked first, then done. */
  async function resetTotp(member: StaffMember) {
    if (!(await askFirst("teamTotp", member.displayName))) return;
    await run(async () => {
      await api(`${teamUrl}/${member.id}/totp/reset`, { method: "POST" });
    }, "أُعيد ضبط المصادقة الثنائية وأُبطلت جلساته — سيُلزم بالتفعيل من جديد عند دخوله التالي.");
  }
  async function removeMember(member: StaffMember) {
    if (!(await askFirst("teamMember", member.displayName))) return;
    await run(async () => {
      await api(`${teamUrl}/${member.id}`, { method: "DELETE" });
    }, "أُزيل العضو من الطاقم وأُبطلت جلساته.");
  }

  async function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const target = event.currentTarget;
    await run(async () => {
      await api(teamUrl, {
        method: "POST",
        body: JSON.stringify({
          email: form.get("email"),
          displayName: form.get("displayName"),
          temporaryPassword: form.get("temporaryPassword"),
          roleCode: form.get("roleCode"),
        }),
      });
      target.reset();
    }, "أُنشئ عضو الطاقم. أرسل له رابط الدخول أدناه مع بريده وكلمة المرور المؤقتة — وسيُلزم بتفعيل المصادقة الثنائية عند أول دخول.");
  }

  return (
    <div className="max-w-[1030px] space-y-5">
      <Card look="xl">
        <SectionLabel icon={UserPlus} className="mb-2">إنشاء عضو بكلمة مرور مؤقتة</SectionLabel>
        <h2 className="mb-5 text-xl font-bold text-codiq-text">إضافة عضو إلى طاقم المنصة</h2>
        <form onSubmit={submitCreate} className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
            <span>البريد الإلكتروني</span>
            <Input
              data-testid="platform-team-create-email"
              name="email"
              type="email"
              required
            />
          </label>
          <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
            <span>الاسم الظاهر</span>
            <Input
              data-testid="platform-team-create-name"
              name="displayName"
              required
              minLength={2}
            />
          </label>
          <div className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
            <label htmlFor="platform-team-create-password-field">
              كلمة مرور مؤقتة (8 خانات فأكثر)
            </label>
            <PasswordInputWithMeter
              id="platform-team-create-password-field"
              data-testid="platform-team-create-password"
              name="temporaryPassword"
              required
              minLength={8}
            />
          </div>
          <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
            <span>الدور</span>
            <SelectField
              data-testid="platform-team-create-role"
              name="roleCode"
              required
              defaultValue="registrations_admin"
            >
              <option value="registrations_admin">{ROLE_LABELS.registrations_admin}</option>
              <option value="accountant">{ROLE_LABELS.accountant}</option>
              <option value="supervisor">{ROLE_LABELS.supervisor}</option>
            </SelectField>
          </label>
          <div className="sm:col-span-2">
            <Button
              data-testid="platform-team-create-submit"
              disabled={busy}
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "إنشاء العضو"}
            </Button>
          </div>
        </form>
      </Card>

      <Card look="xl">
        <div className="mb-5 flex items-center justify-between">
          <SectionLabel icon={UsersRound}>أعضاء الطاقم</SectionLabel>
          <RefreshButton onClick={() => void load()} />
        </div>
        <Notice tone="danger" className="mb-4" testId="platform-team-error">{failure}</Notice>
        <LoginLinkRow
          path="/platform/staff/login"
          label="رابط دخول الطاقم:"
          copied="نُسخ رابط الدخول — أرسله لعضو الطاقم."
          testId="platform-team-copy-login-link"
        />
        <Notice tone="success" className="mb-4" testId="platform-team-notice">
            {notice}
          </Notice>
        {team === null && !failure ? (
          <LoadingLine />
        ) : null}
        {team?.length === 0 ? (
          <p className="text-sm text-codiq-text-muted">
            لا أعضاء بعد؛ أنشئ أول عضو من النموذج أعلاه.
          </p>
        ) : null}
        <div className="space-y-3">
          {team?.map((member) => (
            <Card
              look="sm line"
              key={member.id}
              data-testid={`platform-team-row-${member.email}`}
              className={member.isActive ? "" : SUSPENDED}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-codiq-text">
                    {member.displayName}
                  </p>
                  <p className="truncate text-xs text-codiq-text-muted" dir="ltr">
                    {member.email}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <SelectField
                    aria-label={t("fieldName.memberRole", { name: member.displayName })}
                    data-testid="platform-team-role-select"
                    fieldSize="sm"
                    className="w-auto font-semibold"
                    value={member.roleCode}
                    disabled={busy}
                    onChange={(event) =>
                      void run(async () => {
                        await api(`${teamUrl}/${member.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ roleCode: event.target.value }),
                        });
                      }, "تغيّر الدور — الصلاحيات تُحسم من جديد مع كل طلب.")
                    }
                  >
                    <option value="registrations_admin">
                      {ROLE_LABELS.registrations_admin}
                    </option>
                    <option value="accountant">{ROLE_LABELS.accountant}</option>
                    <option value="supervisor">{ROLE_LABELS.supervisor}</option>
                  </SelectField>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    data-testid="platform-team-active-toggle"
                    className={
                      member.isActive
                        ? "border-codiq-danger-border text-codiq-danger hover:bg-codiq-danger-soft"
                        : "border-codiq-border text-codiq-success hover:bg-codiq-success-soft"
                    }
                    onClick={() =>
                      void run(
                        async () => {
                          await api(`${teamUrl}/${member.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ isActive: !member.isActive }),
                          });
                        },
                        member.isActive
                          ? "أُوقفت العضوية وجلساتها تُرفض فوراً. العضو يبقى في القائمة."
                          : "أُعيد تفعيل العضوية."
                      )
                    }
                  >
                    {member.isActive ? "إيقاف" : "تفعيل"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    data-testid="platform-team-totp-reset"
                    className="text-codiq-text-secondary"
                    onClick={() => void resetTotp(member)}
                  >
                    <KeyRound className="ml-1 h-3.5 w-3.5" />
                    إعادة ضبط المصادقة الثنائية
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    data-testid="platform-team-remove"
                    className="text-codiq-text-secondary"
                    onClick={() => void removeMember(member)}
                  >
                    <UserMinus className="ml-1 h-3.5 w-3.5" />
                    إزالة من الطاقم
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-codiq-text-secondary"
                    onClick={() => setExpanded(expanded === member.id ? null : member.id)}
                  >
                    {expanded === member.id ? "إخفاء الصلاحيات" : "الصلاحيات"}
                  </Button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone="accent">{ROLE_LABELS[member.roleCode]}</Badge>
                <Badge tone={member.isActive ? "success" : "danger"}>
                  {member.isActive ? "نشطة" : "موقوفة"}
                </Badge>
                <Badge tone={member.totpEnrolled ? "success" : "warning"}>
                  {member.totpEnrolled ? "مفعّل" : "بانتظار التفعيل"}
                </Badge>
                {member.permissions.map((permission) => (
                  <Badge key={permission} tone="neutral">
                    {PERMISSION_LABELS[permission as PlatformPermissionCode] ?? permission}
                  </Badge>
                ))}
              </div>
              {expanded === member.id ? (
                <PermissionOverridesEditor
                  codes={PERMISSION_CODES}
                  labels={PERMISSION_LABELS}
                  overrides={member.overrides}
                  testIdPrefix="platform-"
                  saveClassName="mt-3 rounded-xl"
                  busy={busy}
                  onSave={(overrides) =>
                    run(async () => {
                      await api(`${teamUrl}/${member.id}/overrides`, {
                        method: "PUT",
                        body: JSON.stringify({ overrides }),
                      });
                    }, "حُفظت استثناءات الصلاحيات — تسري فوراً، ولا يخرج من حسابه.")
                  }
                />
              ) : null}
            </Card>
          ))}
        </div>
      </Card>
    </div>
  );
}
