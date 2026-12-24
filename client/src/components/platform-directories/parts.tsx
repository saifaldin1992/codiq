/** ق-498 — what both directories are made of: the search over all of them, and stopping one. */
import "@/i18n/for-platform-directories"; // first: its words
import { type ReactNode, useState } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import { EmptyLine } from "@/components/ui/empty-state";
import { TextField } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { t } from "@/i18n";
import type { usePaged } from "@/messaging/usePaged";

export function DirectorySearch(props: {
  words: string;
  onWords: (words: string) => void;
  hint: string;
  testId: string;
}) {
  return (
    <div className="relative max-w-md">
      <Search className="absolute right-3 top-3 h-4 w-4 text-codiq-text-muted" />
      <TextField
        type="search"
        aria-label={props.hint}
        placeholder={props.hint}
        value={props.words}
        onChange={(event) => props.onWords(event.target.value)}
        className="pr-9 pl-3"
        data-testid={props.testId}
      />
    </div>
  );
}

/** The title with its «تحديث». */
export function DirectoryHead(props: { title: ReactNode; onRefresh: () => unknown }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {props.title}
      <RefreshButton onClick={() => void props.onRefresh()} />
    </div>
  );
}

/** The rows, or what stands in their place: read, unread, or none by these words. */
export function DirectoryRows<Row extends { id: string }>(props: {
  list: ReturnType<typeof usePaged<Row>>;
  none: string;
  testId: string;
  children: (row: Row) => ReactNode;
}) {
  const { rows, failure, nextCursor, busy, reload, more } = props.list;
  if (!rows && failure) return <NotRead why={failure} onRetry={() => void reload()} />;
  if (!rows) return <LoadingLine />;
  return (
    <>
      {rows.length === 0 ? <EmptyLine>{props.none}</EmptyLine> : null}
      {failure ? <NotRead why={failure} onRetry={() => void reload()} /> : null}
      <div className="space-y-2" data-testid={props.testId}>
        {rows.map((row) => props.children(row))}
      </div>
      <LoadMoreButton
        cursor={nextCursor}
        busy={busy}
        onLoad={() => void more()}
        testId={`${props.testId}-more`}
      />
    </>
  );
}

/** The words a stop is written with, and its confirmation. */
export function StopForm(props: {
  label: string;
  hint: string;
  note: string;
  busy: boolean;
  onStop: (reason: string) => void;
  onCancel: () => void;
  testId: string;
}) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="w-full space-y-2 rounded-2xl bg-codiq-danger-soft p-3"
      onSubmit={(event) => {
        event.preventDefault();
        props.onStop(reason.trim());
      }}
    >
      <label className="block space-y-1 text-xs font-bold text-codiq-text">
        {props.label}
        <TextField
          autoFocus
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={300}
          placeholder={props.hint}
          fieldSize="sm"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="sm"
          variant="destructive"
          data-testid={props.testId}
          disabled={props.busy || reason.trim().length < 3}
        >
          {props.busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          {t("directory.confirmStop")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={props.onCancel}>
          {t("directory.cancel")}
        </Button>
      </div>
      <p className="text-[11px] leading-5 text-codiq-text-secondary">{props.note}</p>
    </form>
  );
}
