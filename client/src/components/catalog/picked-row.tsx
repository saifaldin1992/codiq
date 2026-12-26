/** One chosen product in its place: a step up, a step down, or out of the list. */
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { t } from "@/i18n";

export type PickedItem = { id: string; name: string; isActive: boolean };

/** `items` with the one at `from` at `to`; out of the list when `to` is -1. */
export function movedItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  const [taken] = next.splice(from, 1);
  if (to >= 0) next.splice(to, 0, taken!);
  return next;
}

export function PickedRow(props: {
  item: PickedItem;
  index: number;
  count: number;
  move: (to: number) => void;
}) {
  const { item, index, count, move } = props;
  return (
    <li className="flex items-center gap-2 rounded-xl bg-codiq-surface-sunken px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 truncate">
        {item.name}
        {item.isActive ? "" : t("picker.isHidden")}
      </span>
      <IconButton
        icon={ArrowUp}
        label={t("picker.up")}
        disabled={!index}
        onClick={() => move(index - 1)}
      />
      <IconButton
        icon={ArrowDown}
        label={t("picker.down")}
        disabled={index === count - 1}
        onClick={() => move(index + 1)}
      />
      <IconButton icon={X} label={t("picker.remove")} onClick={() => move(-1)} />
    </li>
  );
}
