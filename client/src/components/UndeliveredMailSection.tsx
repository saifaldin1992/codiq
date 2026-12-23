/** ق-427 — the owner's list of what never arrived, and «أعد الإرسال» on each and on all. */
import { useCallback, useEffect, useState } from "react";
import { MailX } from "lucide-react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { SectionLabel } from "@/components/ui/section-label";
import { arMail as words, arMailEvents } from "@/i18n/ar-mail";
import { dashboardApi } from "@/lib/dashboard-api";
import { dateTimeFormat as dateTime, numberFormat as number } from "@/lib/locale";
import { mailReason } from "@/lib/mail-reason";
import { notifyDone } from "@/lib/notify";

type FailedMail = {
  id: string;
  eventType: string;
  recipient: string | null;
  store: { slug: string; name: string } | null;
  attempts: number;
  reason: string | null;
  failedAt: string;
  canResend: boolean;
};
type Resent = { resent: number; more?: boolean };

const count = (text: string, value: number) => text.replace("{count}", number.format(value));

function useFailedMail() {
  const [rows, setRows] = useState<FailedMail[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    setFailure(null);
    try {
      await work();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : words.loadFailed);
    } finally {
      setBusy(false);
    }
  }, []);
  const load = useCallback(async (after: string | null) => {
    const next = after ? `&cursor=${encodeURIComponent(after)}` : "";
    const page = await dashboardApi<{ failed: FailedMail[]; nextCursor: string | null }>(
      `/api/platform/mail/failed?limit=20${next}`,
      undefined,
      words.loadFailed
    );
    setRows((previous) => (after ? [...(previous ?? []), ...page.failed] : page.failed));
    setCursor(page.nextCursor);
  }, []);
  useEffect(() => {
    void run(() => load(null));
  }, [run, load]);

  const resend = (url: string) =>
    run(async () => {
      const { resent, more } = await dashboardApi<Resent>(url, { method: "POST" });
      if (resent === 0) notifyDone(words.nothing);
      else notifyDone(count(more ? words.resentMore : words.resent, resent));
      await load(null);
    });
  return { rows, cursor, busy, failure, more: (after: string) => run(() => load(after)), resend };
}

function FailedRow({
  row,
  busy,
  onResend,
}: {
  row: FailedMail;
  busy: boolean;
  onResend: () => void;
}) {
  return (
    <li
      data-testid={`failed-mail-${row.id}`}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-codiq-border px-4 py-3"
    >
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-codiq-text">
          {arMailEvents[row.eventType] ?? row.eventType}
          <Badge tone="neutral" size="sm">
            {row.store?.name ?? words.account}
          </Badge>
        </p>
        <p dir="ltr" className="mt-1 break-all text-xs text-codiq-text-secondary">
          {row.recipient}
        </p>
        <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
          {mailReason(row.reason, "dead_letter")} {count(words.attempts, row.attempts)} ·{" "}
          {dateTime.format(new Date(row.failedAt))}
        </p>
      </div>
      {row.canResend ? (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onResend}>
          {words.resend}
        </Button>
      ) : null}
    </li>
  );
}

export function UndeliveredMailSection() {
  const { rows, cursor, busy, failure, more, resend } = useFailedMail();
  const resendAll = async () => {
    if (await askConfirm(words.confirmAll)) await resend("/api/platform/mail/failed/resend");
  };
  return (
    <Card as="section" look="xl" data-testid="undelivered-mail">
      <SectionLabel icon={MailX} className="mb-2">
        {words.label}
      </SectionLabel>
      <h2 className="mb-1 text-xl font-bold text-codiq-text">{words.title}</h2>
      <p className="mb-4 text-sm leading-7 text-codiq-text-muted">{words.hint}</p>
      {failure ? (
        <Notice tone="danger" className="mb-4">
          {failure}
        </Notice>
      ) : null}
      {rows === null && !failure ? <LoadingLine /> : null}
      {rows?.length === 0 ? <p className="text-sm text-codiq-text-muted">{words.empty}</p> : null}
      {rows?.some((row) => row.canResend) ? (
        <Button
          type="button"
          size="sm"
          className="mb-3"
          disabled={busy}
          data-testid="resend-all-mail"
          onClick={() => void resendAll()}
        >
          {words.resendAll}
        </Button>
      ) : null}
      <ul className="space-y-3">
        {rows?.map((row) => (
          <FailedRow
            key={row.id}
            row={row}
            busy={busy}
            onResend={() => void resend(`/api/platform/mail/failed/${row.id}/resend`)}
          />
        ))}
      </ul>
      <LoadMoreButton cursor={cursor} busy={busy} onLoad={(after) => void more(after)} />
    </Card>
  );
}
