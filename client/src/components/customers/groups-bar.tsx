/**
 * Ideas study ت-2 — the directory's group chips (each with its member count; one tap narrows the
 * list to that group) and the small manager behind «إدارة المجموعات»: add, rename, delete.
 * Deleting a group never deletes its customers; the server says so too.
 */
import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  createGroup,
  deleteGroup,
  fetchCustomerGroups,
  renameGroup,
  type CustomerGroup,
} from "@/lib/customer-groups";
import { notifyDone } from "@/lib/notify";

const CHIP_ON = "bg-codiq-accent text-codiq-on-fill shadow-sm";
const CHIP_OFF =
  "bg-codiq-neutral-soft text-codiq-text-muted hover:bg-codiq-accent-soft hover:text-codiq-accent-hover";
const chip = (on: boolean) =>
  `rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${on ? CHIP_ON : CHIP_OFF}`;
const field =
  "h-8 rounded-lg border border-codiq-border bg-codiq-surface px-2 text-xs text-codiq-text outline-none focus:border-codiq-accent";
const message = (error: unknown) =>
  error instanceof Error ? error.message : t("customers.groups.failed");

/** The store's groups; `reload` after any change so the counts stay true. */
export function useCustomerGroups(storeSlug?: string) {
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const reload = useCallback(async () => {
    if (!storeSlug) return;
    try {
      setGroups(await fetchCustomerGroups(storeSlug));
    } catch {
      setGroups([]); // a viewer without customers.view sees the directory's own error instead
    }
  }, [storeSlug]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { groups, reload };
}

type BarProps = {
  storeSlug: string;
  groups: CustomerGroup[];
  selected: string;
  onSelect: (groupId: string) => void;
  onChanged: () => void;
};

export function GroupsBar({ storeSlug, groups, selected, onSelect, onChanged }: BarProps) {
  const [managing, setManaging] = useState(false);
  return (
    <div className="space-y-2">
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label={t("customers.groups.title")}
      >
        <Tags className="h-4 w-4 text-codiq-text-muted" aria-hidden />
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            data-testid="customer-group-chip"
            aria-pressed={selected === group.id}
            onClick={() => onSelect(selected === group.id ? "" : group.id)}
            className={chip(selected === group.id)}
          >
            {group.name} · {group.memberCount}
          </button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setManaging((open) => !open)}
          className="h-8 rounded-full px-3 text-xs font-bold text-codiq-accent"
        >
          {t("customers.groups.manage")}
        </Button>
      </div>
      {managing ? (
        <GroupsManager
          storeSlug={storeSlug}
          groups={groups}
          onChanged={(removedId) => {
            if (removedId && removedId === selected) onSelect("");
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

type ManagerProps = {
  storeSlug: string;
  groups: CustomerGroup[];
  onChanged: (removedId?: string) => void;
};

function GroupsManager({ storeSlug, groups, onChanged }: ManagerProps) {
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<unknown>, done: string, removedId?: string) {
    setBusy(true);
    setFailure(null);
    try {
      await work();
      notifyDone(done);
      onChanged(removedId);
      return true;
    } catch (error) {
      setFailure(message(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-2xl border border-codiq-border bg-codiq-surface p-3">
      <NewGroupForm
        busy={busy}
        onCreate={(name) => run(() => createGroup(storeSlug, name), t("customers.groups.created"))}
      />
      {failure ? (
        <p role="alert" className="text-xs font-semibold text-codiq-danger">
          {failure}
        </p>
      ) : null}
      {groups.length === 0 ? (
        <p className="text-xs text-codiq-text-muted">{t("customers.groups.empty")}</p>
      ) : null}
      {groups.map((group) => (
        <GroupLine
          key={group.id}
          group={group}
          busy={busy}
          onRename={(next) =>
            run(() => renameGroup(storeSlug, group.id, next), t("customers.groups.renamed"))
          }
          onDelete={() =>
            run(() => deleteGroup(storeSlug, group.id), t("customers.groups.deleted"), group.id)
          }
        />
      ))}
    </div>
  );
}

type LineProps = {
  group: CustomerGroup;
  busy: boolean;
  onRename: (name: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
};

function GroupLine({ group, busy, onRename, onDelete }: LineProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="customer-group-line">
      {draft === null ? (
        <span className="min-w-28 font-bold text-codiq-text">
          {group.name} · {group.memberCount}
        </span>
      ) : (
        <input
          value={draft}
          maxLength={60}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={t("customers.groups.rename")}
          className={`${field} w-40`}
        />
      )}
      {draft === null ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setDraft(group.name)}
          className="h-7 px-2"
        >
          <Pencil className="ml-1 h-3 w-3" /> {t("customers.groups.rename")}
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          disabled={busy || !draft.trim()}
          onClick={async () => {
            if (await onRename(draft.trim())) setDraft(null);
          }}
          className="h-7 px-2"
        >
          {t("customers.groups.save")}
        </Button>
      )}
      <DeleteButton busy={busy} onDelete={onDelete} />
    </div>
  );
}

function NewGroupForm(props: { busy: boolean; onCreate: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await props.onCreate(name.trim())) setName("");
      }}
    >
      <input
        value={name}
        maxLength={60}
        onChange={(event) => setName(event.target.value)}
        aria-label={t("customers.groups.newName")}
        placeholder={t("customers.groups.newName")}
        className={`${field} w-48`}
      />
      <Button
        type="submit"
        size="sm"
        disabled={props.busy || !name.trim()}
        className="h-8 rounded-lg"
      >
        <Plus className="ml-1 h-3.5 w-3.5" /> {t("customers.groups.add")}
      </Button>
    </form>
  );
}

/** Two taps: the first only asks, and says the customers stay. */
function DeleteButton(props: { busy: boolean; onDelete: () => Promise<boolean> }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={props.busy}
      onClick={async () => {
        if (!confirming) {
          setConfirming(true);
          return;
        }
        if (!(await props.onDelete())) setConfirming(false);
      }}
      className="h-7 px-2 text-codiq-danger"
    >
      <Trash2 className="ml-1 h-3 w-3" />
      {confirming ? t("customers.groups.deleteConfirm") : t("customers.groups.delete")}
    </Button>
  );
}
