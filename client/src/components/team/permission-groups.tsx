/**
 * Ideas study ع-3 — the store's permission codes in four folding groups, each with «تحديد الكلّ»
 * that reads checked, unchecked or partly checked. Running the team is not offered: a role the
 * store names never carries it.
 */
import { useEffect, useRef } from "react";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { useDelegation } from "@/lib/may";

const GROUPS = [
  {
    key: "catalog",
    label: "team.group.catalog",
    codes: [
      "catalog.products.view",
      "catalog.products.create",
      "catalog.products.update",
      "catalog.products.delete",
      "catalog.categories.manage",
      "inventory.update",
      "catalog.costs.manage",
    ],
  },
  {
    key: "orders",
    label: "team.group.orders",
    codes: ["orders.view", "orders.update", "pos.sell", "pos.return"],
  },
  {
    key: "customers",
    label: "team.group.customers",
    codes: ["customers.view", "customers.manage", "messages.reply"],
  },
  {
    key: "store",
    label: "team.group.store",
    codes: ["settings.manage", "catalog.trash.view", "catalog.trash.restore", "catalog.audit.view"],
  },
] as const;

type Props = {
  labels: Record<string, string>;
  value: string[];
  onChange: (codes: string[]) => void;
};

/** A checkbox that can also show «some of them» (the DOM's indeterminate state). */
function GroupBox({
  all,
  some,
  onToggle,
  label,
}: {
  all: boolean;
  some: boolean;
  onToggle: () => void;
  label: string;
}) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = some && !all;
  }, [all, some]);
  return (
    <input
      ref={box}
      type="checkbox"
      aria-label={label}
      checked={all}
      onChange={onToggle}
      className="h-4 w-4 accent-codiq-accent"
    />
  );
}

export function PermissionGroups({ labels, value, onChange }: Props) {
  const { mayGrant } = useDelegation();
  const has = (code: string) => value.includes(code);
  const toggle = (codes: readonly string[], on: boolean) =>
    onChange(
      on ? Array.from(new Set([...value, ...codes])) : value.filter((c) => !codes.includes(c))
    );
  return (
    <div className="space-y-2">
      {GROUPS.map(({ codes: all, ...group }) => {
        const codes = all.filter((code) => mayGrant([code]));
        if (!codes.length) return null;
        const held = codes.filter(has).length;
        const name = t(group.label);
        return (
          <details
            key={group.key}
            open
            data-testid={`role-group-${group.key}`}
            className="rounded-xl border border-codiq-border bg-codiq-surface px-3 py-2"
          >
            <summary className="flex cursor-pointer items-center gap-2 text-xs font-bold text-codiq-text">
              <GroupBox
                all={held === codes.length}
                some={held > 0}
                label={t("team.group.all", { group: name })}
                onToggle={() => toggle(codes, held < codes.length)}
              />
              {name}
              <span className="text-codiq-text-muted">
                {t("team.group.count", { held: num(held), total: num(codes.length) })}
              </span>
            </summary>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {codes.map((code) => (
                <label
                  key={code}
                  className="flex items-center gap-2 text-xs text-codiq-text-secondary"
                >
                  <input
                    type="checkbox"
                    data-testid={`role-code-${code}`}
                    checked={has(code)}
                    onChange={(event) => toggle([code], event.target.checked)}
                    className="h-4 w-4 accent-codiq-accent"
                  />
                  {labels[code] ?? code}
                </label>
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}
