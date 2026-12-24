/**
 * codiq phase 14 — merchant team management. Every action calls the server team API;
 * the UI never computes authorization locally.
 */
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, UserPlus, UsersRound } from "lucide-react";
import { DeletionFlow, useDeletion } from "@/components/DeletionFlow";
import { RefreshButton } from "@/components/RefreshButton";
import {
  MemberActions,
  type TeamMembership as Membership,
  StoreRolesManager,
} from "@/components/team";
import { TeamInvitePrompt } from "@/components/TeamInvitation";
import { STAFF_ROLE_LABELS as ROLE_LABELS } from "@/config/staff-navigation";
import {
  teamApi as api,
  PermissionOverridesEditor,
  TeamApiError,
  teamErrorText,
} from "@/components/TeamShared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { PasswordInputWithMeter } from "@/components/ui/password-input-with-meter";
import { SectionLabel } from "@/components/ui/section-label";
import type { StorePermissionCode } from "@/config/store-permission-codes";
import { useDelegation } from "@/lib/may";
import { useStoreRoles } from "@/lib/store-roles";
import { PERMISSION_LABELS } from "../config/store-permission-labels";
import { LoginLinkRow } from "./team/LoginLinkRow";
import { MemberStatus } from "./team/presence";

const PERMISSION_CODES = Object.keys(PERMISSION_LABELS) as StorePermissionCode[];

const errorText = (error: unknown) =>
  teamErrorText(error, {
    STAFF_PERMISSION_DENIED: "لا تملك صلاحية إدارة الفريق.",
    EMAIL_RESERVED_FOR_PLATFORM_OWNER:
      "هذا البريد محجوز لهوية أخرى في المنصة ولا يمكن استخدامه لموظف.",
    DUPLICATE_IDENTITY: "هذا البريد محجوز لهوية أخرى في المنصة ولا يمكن استخدامه لموظف.",
  });

export function StoreTeamManager({ storeSlug }: { storeSlug?: string }) {
  const [team, setTeam] = useState<Membership[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const deletion = useDeletion();
  // ق-228: the address belongs to a staff identity already — the merchant is
  // asked whether he means the same person before anyone is attached.
  const [linkCandidate, setLinkCandidate] = useState<{
    email: string;
    displayName: string;
    temporaryPassword: string;
    roleCode: string;
  } | null>(null);
  const teamUrl = storeSlug ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/team` : null;
  const { roles, failure: rolesFailure, reload: reloadRoles } = useStoreRoles(storeSlug);
  const { mayGrant, mayActOn } = useDelegation();

  const load = useCallback(async () => {
    if (!teamUrl) return;
    try {
      const result = await api<{ team: Membership[] }>(teamUrl);
      setTeam(result.team);
      setFailure(null);
    } catch (error) {
      setTeam(null);
      setFailure(errorText(error));
    }
  }, [teamUrl]);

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
      await Promise.all([load(), reloadRoles()]);
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  /**
   * ق-228 — linking an EXISTING identity is a second, explicit act.
   *
   * The server refuses `STAFF_EMAIL_ALREADY_REGISTERED` when the address already
   * belongs to a live staff identity: one person genuinely does work in two
   * shops, but attaching him used to happen SILENTLY, so whoever typed an address
   * first won that person's identity. Here the merchant is shown what he is about
   * to do — and told plainly that the employee keeps his own password — and only
   * a deliberate confirmation sends `linkExisting`.
   */
  async function createMember(
    fields: { email: string; displayName: string; temporaryPassword: string; roleCode: string },
    linkExisting: boolean
  ) {
    if (!teamUrl) return;
    await api(teamUrl, {
      method: "POST",
      body: JSON.stringify({
        email: fields.email,
        // A person with an identity keeps his name and password: the server ignores both
        // here, and sending them would be this shop setting another shop's credentials.
        ...(linkExisting
          ? { linkExisting: true }
          : { displayName: fields.displayName, temporaryPassword: fields.temporaryPassword }),
        roleCode: fields.roleCode,
      }),
    });
  }

  async function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!teamUrl) return;
    const form = new FormData(event.currentTarget);
    const target = event.currentTarget;
    const fields = {
      email: String(form.get("email") ?? ""),
      displayName: String(form.get("displayName") ?? ""),
      temporaryPassword: String(form.get("temporaryPassword") ?? ""),
      roleCode: String(form.get("roleCode") ?? "store_staff"),
    };
    setLinkCandidate(null);
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      await createMember(fields, false);
      target.reset();
      setNotice(
        "أُنشئ الموظف وأُسندت عضويته للمتجر الحالي. أرسل له رابط الدخول أدناه مع بريده وكلمة المرور المؤقتة."
      );
      await load();
    } catch (error) {
      // Not a failure — a question. He may genuinely be the same person.
      if (error instanceof TeamApiError && error.code === "STAFF_EMAIL_ALREADY_REGISTERED")
        setLinkCandidate(fields);
      else setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function confirmLink() {
    if (!linkCandidate) return;
    const fields = linkCandidate;
    await run(async () => {
      await createMember(fields, true);
      setLinkCandidate(null);
    }, "أُرسلت إليه دعوة — يُضاف إلى فريقك حين يقبلها بنفسه.");
  }

  if (!storeSlug) {
    return (
      <Notice tone="danger" className="max-w-[760px]">
        اختر متجرًا من «متاجري» قبل إدارة الفريق.
      </Notice>
    );
  }

  return (
    <div className="max-w-[1030px] space-y-5">
      <DeletionFlow
        storeSlug={storeSlug}
        deletion={deletion}
        reload={load}
        say={setNotice}
        restored="أُعيدت العضوية إلى الفريق. صلاحياته الخاصة عادت معه، وعليه تسجيل الدخول من جديد."
        deactivated="أُوقفت العضوية بدل إزالتها — الموظف يبقى في القائمة."
      />
      <Card look="xl">
        <SectionLabel icon={UserPlus} className="mb-2">
          إنشاء موظف بكلمة مرور مؤقتة
        </SectionLabel>
        <h2 className="mb-5 text-xl font-bold text-codiq-text">إضافة عضو إلى فريق المتجر الحالي</h2>
        <form onSubmit={submitCreate} className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
            <span>البريد الإلكتروني</span>
            <Input data-testid="team-create-email" name="email" type="email" required />
          </label>
          <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
            <span>الاسم الظاهر</span>
            <Input data-testid="team-create-name" name="displayName" required minLength={2} />
          </label>
          <div className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
            <label htmlFor="team-create-password-field">كلمة مرور مؤقتة (8 خانات فأكثر)</label>
            <PasswordInputWithMeter
              id="team-create-password-field"
              data-testid="team-create-password"
              name="temporaryPassword"
              required
              minLength={8}
            />
          </div>
          <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
            <span>الدور</span>
            <SelectField
              data-testid="team-create-role"
              name="roleCode"
              required
              defaultValue="store_staff"
            >
              <option value="store_staff">{ROLE_LABELS.store_staff}</option>
              {mayGrant(PERMISSION_CODES) ? (
                <option value="store_manager">{ROLE_LABELS.store_manager}</option>
              ) : null}
            </SelectField>
          </label>
          <div className="sm:col-span-2">
            <Button
              data-testid="team-create-submit"
              disabled={busy}
              className="bg-codiq-accent text-codiq-on-fill hover:bg-codiq-accent-hover"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "إنشاء الموظف"}
            </Button>
          </div>
        </form>
        {/* ق-228: the address already belongs to someone on the platform. That is
            a question, not a failure — one person does work in two shops — but it
            is the merchant's to answer, not the server's to assume. */}
        {linkCandidate ? (
          <TeamInvitePrompt
            email={linkCandidate.email}
            busy={busy}
            onConfirm={() => void confirmLink()}
            onCancel={() => setLinkCandidate(null)}
          />
        ) : null}
      </Card>

      <Card look="xl">
        <div className="mb-5 flex items-center justify-between">
          <SectionLabel icon={UsersRound}>أعضاء الفريق</SectionLabel>
          <RefreshButton onClick={() => void load()} />
        </div>
        <Notice tone="danger" className="mb-4" testId="team-error">{failure}</Notice>
        {/* الموظف يصل بدعوة لا من الصفحة التعريفية (قرار المالك — رابط
            /staff/login حُذف منها)، فهذه هي الدعوة: التاجر ينسخها ويرسلها
            لموظفه على واتساب مع بريده وكلمة المرور المؤقتة. */}
        <LoginLinkRow
          path="/staff/login"
          label="رابط دخول موظفيك:"
          copied="نُسخ رابط الدخول — أرسله لموظفك."
          testId="team-copy-staff-link"
        />
        <Notice tone="success" className="mb-4" testId="team-notice">{notice}</Notice>
        <StoreRolesManager
          storeSlug={storeSlug}
          roles={roles}
          unread={rolesFailure}
          labels={PERMISSION_LABELS}
          onChanged={() => Promise.all([load(), reloadRoles()]).then(() => undefined)}
        />
        {team === null && !failure ? (
          <LoadingLine />
        ) : null}
        {/* ق-96: كان «أنشئي» — خطاب بالمؤنث في نص يقرأه التاجر، وهو مصدر الترجمة في P27-9. */}
        {team?.length === 0 ? (
          <p className="text-sm text-codiq-text-muted">
            لا يوجد أعضاء بعد؛ أنشئ أول موظف من النموذج أعلاه.
          </p>
        ) : null}
        <div className="space-y-3">
          {team?.map((membership) => (
            <Card
              look="sm line"
              key={membership.id}
              data-testid={`team-row-${membership.staff.email}`}
              className={membership.isActive ? "" : "border-dashed border-codiq-danger-border"}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-codiq-text">
                    {membership.staff.displayName}
                  </p>
                  <MemberStatus {...membership} />
                  <p className="truncate text-xs text-codiq-text-muted" dir="ltr">
                    {membership.staff.email}
                  </p>
                </div>
                {mayActOn(membership) ? (
                  <MemberActions
                    storeSlug={storeSlug ?? ""}
                    member={membership}
                    roles={roles}
                    busy={busy}
                    run={run}
                    expanded={expanded === membership.id}
                    onExpand={() => setExpanded(expanded === membership.id ? null : membership.id)}
                    onRemove={() => {
                      setNotice(null);
                      deletion.ask({
                        entityType: "staff_membership",
                        id: membership.id,
                        label: membership.staff.displayName,
                        secondary: membership.staff.email,
                      });
                    }}
                  />
                ) : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone="accent">
                  {membership.customRole?.name ?? ROLE_LABELS[membership.roleCode]}
                </Badge>
                <Badge tone={membership.isActive ? "success" : "danger"}>
                  {membership.isActive ? "نشطة" : "موقوفة"}
                </Badge>
                {membership.permissions.map((permission) => (
                  <Badge key={permission} tone="neutral">
                    {PERMISSION_LABELS[permission as StorePermissionCode] ?? permission}
                  </Badge>
                ))}
              </div>
              {expanded === membership.id ? (
                <PermissionOverridesEditor
                  codes={PERMISSION_CODES}
                  labels={PERMISSION_LABELS}
                  overrides={membership.overrides}
                  testIdPrefix=""
                  saveClassName="mt-3 rounded-xl bg-codiq-accent text-codiq-on-fill hover:bg-codiq-accent-hover"
                  busy={busy}
                  mayAllow={(code) => mayGrant([code])}
                  onSave={(overrides) =>
                    run(async () => {
                      await api(`${teamUrl}/${membership.id}/overrides`, {
                        method: "PUT",
                        body: JSON.stringify({ overrides }),
                      });
                    }, "حُفظت استثناءات الصلاحيات.")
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
