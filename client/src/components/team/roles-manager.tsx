/**
 * Ideas study ع-3 — «أدوار الفريق»: the roles the store names itself. Each one is a name and a
 * set of codes picked in folding groups; it is handed to a member from the role menu on his row.
 * The server holds every rule (no team.manage in a role, a manager cannot put in a code he lacks,
 * a role someone holds is not deleted); this screen says its refusals as they come.
 */
import { useState } from "react";
import { LoaderCircle, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { askDelete } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { useDelegation } from "@/lib/may";
import { notifyDone } from "@/lib/notify";
import { deleteRole, saveRole, type RoleDraft, type StoreRole } from "@/lib/store-roles";
import { PermissionGroups } from "./permission-groups";
import { PlanGate } from "@/components/plans/PlanGate";
import { PanelNotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { TextField } from "@/components/ui/field";

type Props = {
  /** Absent while the team screen has no store yet: the panel waits for one. */
  storeSlug?: string;
  roles: StoreRole[];
  /** Why the roles did not arrive, when they did not. */
  unread: string | null;
  labels: Record<string, string>;
  /** After any change: the roles and the team both reload (a member's codes may have moved). */
  onChanged: () => Promise<void>;
};

const failureText = (error: unknown) => (error instanceof Error ? error.message : String(error));

function RoleForm({
  initial,
  labels,
  busy,
  onSave,
  onCancel,
}: {
  initial: RoleDraft;
  labels: Record<string, string>;
  busy: boolean;
  onSave: (draft: RoleDraft) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  return (
    <form
      data-testid="role-form"
      className="mt-3 space-y-3 rounded-2xl bg-codiq-surface-sunken p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(draft);
      }}
    >
      <label className="block text-xs font-bold text-codiq-text-secondary">
        {t("team.roles.name")}
        <TextField
          required
          maxLength={60}
          data-testid="role-name"
          placeholder={t("team.roles.nameHint")}
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          className="mt-1.5"
        />
      </label>
      <PermissionGroups
        labels={labels}
        value={draft.permissions}
        onChange={(permissions) => setDraft({ ...draft, permissions })}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy} data-testid="role-save">
          {busy ? <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" /> : null}
          {t("team.roles.save")}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>
          {t("team.roles.cancel")}
        </Button>
      </div>
    </form>
  );
}

function RoleLine({
  role,
  busy,
  onEdit,
  onDelete,
}: {
  role: StoreRole;
  busy: boolean;
  onEdit: (roleId: string) => void;
  onDelete: (role: StoreRole) => void;
}) {
  const { mayGrant } = useDelegation();
  return (
    <li
      data-testid={`role-row-${role.name}`}
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-codiq-border bg-codiq-surface px-3 py-2"
    >
      <span className="text-sm font-bold text-codiq-text">{role.name}</span>
      <span className="text-xs text-codiq-text-muted">
        {t("team.roles.codes", { count: num(role.permissions.length) })} ·{" "}
        {t("team.roles.members", { count: num(role.memberCount) })}
      </span>
      <span className="flex gap-1">
        {mayGrant(role.permissions) ? (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onEdit(role.id)}>
            <Pencil className="ml-1 h-3.5 w-3.5" />
            {t("team.roles.edit")}
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onDelete(role)}>
          <Trash2 className="ml-1 h-3.5 w-3.5" />
          {t("team.roles.delete")}
        </Button>
      </span>
    </li>
  );
}

function RolesHeader({ busy, onNew }: { busy: boolean; onNew: () => void }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-black text-codiq-text">
          <ShieldCheck className="h-4 w-4 text-codiq-accent" />
          {t("team.roles.title")}
        </h3>
        <Button size="sm" variant="outline" disabled={busy} onClick={onNew}>
          <Plus className="ml-1 h-3.5 w-3.5" />
          {t("team.roles.new")}
        </Button>
      </div>
      <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{t("team.roles.body")}</p>
    </>
  );
}

/** The panel's state and its three acts; every success reloads the roles and the team. */
function useRoleEditor(storeSlug: string | undefined, onChanged: () => Promise<void>) {
  // null = no form; "" = a new role; an id = that role's edit.
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function act(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setFailure(null);
    try {
      await action();
      setEditing(null);
      notifyDone(done);
      await onChanged();
    } catch (error) {
      setFailure(failureText(error));
    } finally {
      setBusy(false);
    }
  }
  const slug = storeSlug ?? "";
  const save = (draft: RoleDraft, roleId?: string) => {
    if (!draft.permissions.length) return setFailure(t("team.roles.pickOne"));
    const named = { ...draft, name: draft.name.trim() };
    void act(() => saveRole(slug, named, roleId), t("team.roles.saved", { name: named.name }));
  };
  const remove = async (role: StoreRole) => {
    if (!(await askDelete(t("team.roles.deleteAsk", { name: role.name })))) return;
    void act(() => deleteRole(slug, role.id), t("team.roles.deleted"));
  };
  return { editing, setEditing, busy, failure, save, remove };
}

export function StoreRolesManager({ storeSlug, roles, unread, labels, onChanged }: Props) {
  const { editing, setEditing, busy, failure, save, remove } = useRoleEditor(storeSlug, onChanged);
  const current = roles.find((role) => role.id === editing);
  if (!storeSlug) return null;
  if (unread)
    return <PanelNotRead of={t("team.roles.title")} why={unread} onRetry={onChanged} />;

  return (
    <PlanGate storeSlug={storeSlug} feature="custom_roles">
      <section data-testid="store-roles" className="rounded-2xl border border-codiq-border p-4">
        <RolesHeader busy={busy} onNew={() => setEditing("")} />
        <Notice tone="danger" size="sm" className="mt-2">{failure}</Notice>
        {editing !== null ? (
          <RoleForm
            key={editing}
            initial={current ? { name: current.name, permissions: current.permissions } : EMPTY}
            labels={labels}
            busy={busy}
            onSave={(draft) => save(draft, current?.id)}
            onCancel={() => setEditing(null)}
          />
        ) : null}
        {roles.length ? (
          <ul className="mt-3 space-y-2">
            {roles.map((role) => (
              <RoleLine
                key={role.id}
                role={role}
                busy={busy}
                onEdit={setEditing}
                onDelete={remove}
              />
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-codiq-text-muted">{t("team.roles.empty")}</p>
        )}
      </section>
    </PlanGate>
  );
}

const EMPTY: RoleDraft = { name: "", permissions: [] };
