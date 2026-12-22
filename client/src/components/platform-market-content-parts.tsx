/** ق-386 — the pieces the banner, collection and mall editors of «محتوى السوق» share. */
import { arSharedPieces as words } from "@/i18n/ar-shared-pieces";
import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { DeleteButton } from "@/components/ui/icon-button";
import { t } from "@/i18n";

/** The word to look for: Enter or the button runs the search. */
export function FinderField(props: {
  value: string;
  onChange: (value: string) => void;
  onSearch: () => void;
  placeholder: string;
  testId?: string;
}) {
  return (
    <div className="flex gap-2">
      <TextField
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          props.onSearch();
        }}
        placeholder={props.placeholder}
        data-testid={props.testId}
      />
      <Button
        aria-label={t("fieldName.search")}
        size="sm"
        variant="outline"
        onClick={props.onSearch}
      >
        <Search className="h-4 w-4" />
      </Button>
    </div>
  );
}

/** What was found; a tap adds it. */
export function FoundList<T>(props: {
  found: T[];
  keyOf: (one: T) => string;
  nameOf: (one: T) => string;
  onPick: (one: T) => void;
  testPrefix?: string;
}) {
  if (!props.found.length) return null;
  return (
    <ul className="space-y-1">
      {props.found.map((one) => (
        <li key={props.keyOf(one)}>
          <button
            type="button"
            onClick={() => props.onPick(one)}
            className="w-full rounded-lg bg-codiq-surface-sunken px-3 py-1.5 text-right text-xs"
            data-testid={props.testPrefix ? `${props.testPrefix}-${props.keyOf(one)}` : undefined}
          >
            + {props.nameOf(one)}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** What was added so far, each with its «إزالة». */
export function PickedList<T extends { name: string }>(props: {
  picked: T[];
  keyOf: (one: T) => string;
  onChange: (picked: T[]) => void;
  testId?: string;
}) {
  return (
    <ul className="space-y-1" data-testid={props.testId}>
      {props.picked.map((one) => (
        <li
          key={props.keyOf(one)}
          className="flex justify-between rounded-lg bg-codiq-surface-sunken px-3 py-1.5 text-xs"
        >
          {one.name}
          <DeleteButton
            label={words.remove}
            onClick={() => props.onChange(props.picked.filter((other) => other !== one))}
          />
        </li>
      ))}
    </ul>
  );
}

/** «حفظ», and «إلغاء» while an existing one is being edited. */
export function SaveRow(props: {
  editing: boolean;
  disabled: boolean;
  onSave: () => void;
  onCancel: () => void;
  label?: string;
  testId?: string;
}) {
  return (
    <div className="flex gap-2">
      <Button onClick={props.onSave} disabled={props.disabled} data-testid={props.testId}>
        {props.label ?? words.save}
      </Button>
      {props.editing ? (
        <Button variant="outline" onClick={props.onCancel}>{words.cancel}</Button>
      ) : null}
    </div>
  );
}

/** One saved collection or mall: its words, a link if it has one, then edit and delete. */
export function SavedRow(props: {
  title: ReactNode;
  detail: ReactNode;
  link?: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <Card
      as="li"
      look="sm line"
      className="flex flex-wrap items-center justify-between gap-2"
    >
      <div>
        <p className="text-sm font-bold text-codiq-text">{props.title}</p>
        <p className="text-xs text-codiq-text-muted">{props.detail}</p>
      </div>
      <div className="flex gap-2">
        {props.link}
        <Button size="sm" variant="outline" onClick={props.onEdit}>{words.edit}</Button>
        <DeleteButton label={words.delete} onClick={props.onDelete} />
      </div>
    </Card>
  );
}
