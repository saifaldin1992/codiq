/**
 * Ideas study ت-2 — the directory's group chips (each with its member count; one tap narrows the
 * list to that group) and the small manager behind «إدارة المجموعات»: add, rename, delete.
 * Deleting a group never deletes its customers; the server says so too.
 */
import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  createGroup,
  deleteGroup,
  fetchCustomerGroups,
  renameGroup,
  type CustomerGroup,
} from "@/lib/customer-groups";
import { num } from "@/lib/locale";
import { useMay } from "@/lib/may";
import { notifyDone } from "@/lib/notify";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";

const message = (error: unknown) =>
  error instanceof Error ? error.message : t("customers.groups.failed");

/** The store's groups; `reload` after any change so the counts stay true. */
export function useCustomerGroups(storeSlug?: string) {
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!storeSlug) return;
    try {
      setGroups(await fetchCustomerGroups(storeSlug));
      setFailure(null);
    } catch (error) {
      setGroups([]); // a viewer without customers.view sees the directory's own error instead
      setFailure(message(error));
    }
  }, [storeSlug]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { groups, reload, failure };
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
  const mayManage = useMay()("customers.manage");
  if (!groups.length && !mayManage) return null;
  return (
    <div className="space-y-2">
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label={t("customers.groups.title")}
      >
        <Tags className="h-4 w-4 text-codiq-text-muted" aria-hidden />
        {groups.map((group) => (
          <Chip
            on={selected === group.id}
            key={group.id}
            data-testid="customer-group-chip"
            onClick={() => onSelect(selected === group.id ? "" : group.id)}
          >
            {group.name} · {num(group.memberCount)}
          </Chip>
        ))}
        {mayManage ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setManaging((open) => !open)}
            className="h-8 px-3 text-xs font-bold text-codiq-accent"
          >
            {t("customers.groups.manage")}
          </Button>
        ) : null}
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

/** «مجاميع الزبائن» (ق-407): the same manager, on a page of its own. */
export function CustomerGroupsScreen({ storeSlug }: { storeSlug: string }) {
  const { groups, reload, failure } = useCustomerGroups(storeSlug);
  return (
    <div className="max-w-[760px]" data-testid="customer-groups">
      {failure ? (
        <NotRead why={failure} onRetry={() => void reload()} />
      ) : (
        <GroupsManager storeSlug={storeSlug} groups={groups} onChanged={() => void reload()} />
      )}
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
    <Card look="sm line" className="space-y-2">
      <NewGroupForm
        busy={busy}
        onCreate={(name) => run(() => createGroup(storeSlug, name), t("customers.groups.created"))}
      />
      <Notice tone="danger" size="sm">{failure}</Notice>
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
    </Card>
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
          {group.name} · {num(group.memberCount)}
        </span>
      ) : (
        <TextField
          value={draft}
          maxLength={60}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={t("customers.groups.rename")}
          fieldSize="sm"
          className="w-40"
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
      <DeleteButton name={group.name} busy={busy} onDelete={onDelete} />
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
      <TextField
        value={name}
        maxLength={60}
        onChange={(event) => setName(event.target.value)}
        aria-label={t("customers.groups.newName")}
        placeholder={t("customers.groups.newName")}
        fieldSize="sm"
        className="w-48"
      />
      <Button
        type="submit"
        size="sm"
        disabled={props.busy || !name.trim()}
        className="h-8"
      >
        <Plus className="ml-1 h-3.5 w-3.5" /> {t("customers.groups.add")}
      </Button>
    </form>
  );
}

/** Asks first, and says the customers stay. */
function DeleteButton(props: { name: string; busy: boolean; onDelete: () => Promise<boolean> }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={props.busy}
      onClick={async () => {
        if (await askFirst("group", props.name)) await props.onDelete();
      }}
      className="h-7 px-2 text-codiq-danger"
    >
      <Trash2 className="ml-1 h-3 w-3" />
      {t("customers.groups.delete")}
    </Button>
  );
}
