/**
 * Ideas study ت-2 — a customer's groups on their directory row: each one a badge with its own
 * «×», and a short list to add the customer to a group they are not in yet.
 */
import { useState } from "react";
import { X } from "lucide-react";
import { t } from "@/i18n";
import { changeMembers, type CustomerGroup, type GroupTag } from "@/lib/customer-groups";

type Props = {
  storeSlug: string;
  customerId: string;
  tags: GroupTag[];
  groups: CustomerGroup[];
  onChanged: (tags: GroupTag[]) => void;
  onError: (message: string) => void;
};

export function RowGroups({ storeSlug, customerId, tags, groups, onChanged, onError }: Props) {
  const [busy, setBusy] = useState(false);
  const missing = groups.filter((group) => !tags.some((tag) => tag.id === group.id));

  async function change(group: GroupTag, add: boolean) {
    setBusy(true);
    try {
      await changeMembers(
        storeSlug,
        group.id,
        add ? { add: [customerId] } : { remove: [customerId] }
      );
      onChanged(
        add
          ? [...tags, { id: group.id, name: group.name }]
          : tags.filter((tag) => tag.id !== group.id)
      );
    } catch (error) {
      onError(error instanceof Error ? error.message : t("customers.groups.failed"));
    } finally {
      setBusy(false);
    }
  }

  if (tags.length === 0 && missing.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-1" data-testid="customer-row-groups">
      {tags.map((tag) => (
        <GroupBadge key={tag.id} tag={tag} busy={busy} onRemove={() => void change(tag, false)} />
      ))}
      {missing.length > 0 ? (
        <AddToGroup choices={missing} busy={busy} onPick={(group) => void change(group, true)} />
      ) : null}
    </span>
  );
}

function GroupBadge(props: { tag: GroupTag; busy: boolean; onRemove: () => void }) {
  return (
    <span className="flex items-center gap-0.5 rounded-full bg-codiq-accent-soft px-2 py-0.5 text-[10px] font-bold text-codiq-accent-on-soft">
      {props.tag.name}
      <button
        type="button"
        disabled={props.busy}
        onClick={props.onRemove}
        aria-label={t("customers.groups.removeFrom", { name: props.tag.name })}
        className="rounded-full p-0.5 hover:bg-codiq-accent/10"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function AddToGroup(props: {
  choices: CustomerGroup[];
  busy: boolean;
  onPick: (group: CustomerGroup) => void;
}) {
  return (
    <select
      value=""
      disabled={props.busy}
      aria-label={t("customers.groups.addTo")}
      onChange={(event) => {
        const group = props.choices.find((option) => option.id === event.target.value);
        if (group) props.onPick(group);
      }}
      className="h-6 rounded-full border border-codiq-border bg-codiq-surface px-1.5 text-[10px] text-codiq-text-muted"
    >
      <option value="">{t("customers.groups.addTo")}</option>
      {props.choices.map((group) => (
        <option key={group.id} value={group.id}>
          {group.name}
        </option>
      ))}
    </select>
  );
}
