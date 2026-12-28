/**
 * codiq approved addition (2026-08-26) — the platform-owner upgrade-request
 * queue. Merchants file upgrade/downgrade requests from the pricing CTA or
 * their subscription panel; approval assigns the plan atomically on the server
 * (manual until phase 25A automates billing).
 */
import { useCallback, useEffect, useState } from "react";
import { ArrowUpCircle, Check, X } from "lucide-react";
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { dashboardApi as api, failureText } from "@/lib/dashboard-api";
import type { PaymentMethod } from "@/lib/account";
import { confirmPlanChange } from "@/lib/plan-change";
import { accountText } from "@/lib/account";
import { PaymentReceivedToggle } from "@/components/SubscriptionBilling";
import { dayTime, iqd, num } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { planTitle } from "@shared/plans/plan-name";

type RequestRow = {
  id: string;
  status: "pending" | "approved" | "rejected";
  note: string | null;
  createdAt: string;
  decidedAt: string | null;
  merchant: { id: string; email: string; businessName: string };
  requestedPlan: { code: string; name: string; monthlyPriceIqd: number };
};

const STATUS_BADGES: Record<RequestRow["status"], { label: string; className: string }> = {
  pending: { label: "قيد المراجعة", className: "bg-codiq-warning-soft text-codiq-warning" },
  approved: {
    label: "معتمد",
    className: "bg-codiq-success-soft text-codiq-success",
  },
  rejected: {
    label: "مرفوض",
    className: "bg-codiq-danger-soft text-codiq-danger",
  },
};

function RequestCard({
  request,
  onDecide,
  busy,
}: {
  request: RequestRow;
  onDecide: (
    request: RequestRow,
    action: "approve" | "reject",
    paid: PaymentMethod | null
  ) => Promise<void>;
  busy: boolean;
}) {
  const badge = STATUS_BADGES[request.status];
  // ق-272: approving a paid plan asks whether the first month's money is in hand.
  const [paid, setPaid] = useState<PaymentMethod | null>(null);
  return (
    <Card
      look="sm"
      data-testid={`upgrade-request-row-${request.id}`}
      className={request.status === "pending" ? "" : "opacity-70"}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-codiq-text">
            {request.merchant.businessName}
          </p>
          <p className="truncate text-xs text-codiq-text-muted" dir="ltr">
            {request.merchant.email}
          </p>
        </div>
        <div className="text-left">
          <p className="text-sm font-bold text-codiq-accent">
            إلى {planTitle(request.requestedPlan.name)}
          </p>
          <p className="text-xs text-codiq-text-muted">
            {request.requestedPlan.monthlyPriceIqd === 0
              ? "مجانية"
              : `${iqd(request.requestedPlan.monthlyPriceIqd)} شهرياً`}
          </p>
        </div>
        <Badge className={badge.className}>{badge.label}</Badge>
      </div>
      {request.note ? (
        <p className="mt-2 rounded-xl bg-codiq-canvas px-3 py-2 text-xs text-codiq-text-secondary">
          {request.note}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-codiq-text-muted">
          أُرسل: {dayTime(request.createdAt)}
          {request.decidedAt ? ` · حُسم: ${dayTime(request.decidedAt)}` : ""}
        </p>
        {request.status === "pending" ? (
          <div className="flex items-center gap-2">
            {request.requestedPlan.monthlyPriceIqd > 0 ? (
              <PaymentReceivedToggle paid={paid} onChange={setPaid} disabled={busy} />
            ) : null}
            <Button
              data-testid={`upgrade-approve-${request.id}`}
              disabled={busy}
              onClick={() => void onDecide(request, "approve", paid)}
              size="sm"
              className="bg-codiq-success text-codiq-on-fill hover:bg-codiq-success-hover"
            >
              <Check className="ml-1 h-4 w-4" /> اعتماد
            </Button>
            <Button
              data-testid={`upgrade-reject-${request.id}`}
              disabled={busy}
              onClick={() => void onDecide(request, "reject", null)}
              size="sm"
              variant="outline"
              className="border-codiq-danger-border text-codiq-danger hover:bg-codiq-danger-soft"
            >
              <X className="ml-1 h-4 w-4" /> رفض
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export function UpgradeRequestsPanel() {
  const [requests, setRequests] = useState<RequestRow[] | null>(null);
  // 20-2: the queue used to load EVERY upgrade request ever made — decided ones
  // are never removed — and re-sort them in the browser. It is newest-first and
  // keyset-paged now, and `pendingCount` comes from the server so «لا توجد
  // طلبات» cannot be said while a pending one waits on page 2.
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (cursor?: string) => {
    if (cursor) setLoadingMore(true);
    try {
      const query = new URLSearchParams({ limit: "50" });
      if (cursor) query.set("cursor", cursor);
      const result = await api<{
        requests: RequestRow[];
        nextCursor: string | null;
        pendingCount: number;
      }>(`/api/platform/upgrade-requests?${query.toString()}`);
      setRequests((current) =>
        cursor ? [...(current ?? []), ...result.requests] : result.requests
      );
      setNextCursor(result.nextCursor);
      setPendingCount(result.pendingCount);
      setFailure(null);
    } catch (error) {
      setFailure(failureText(error));
      if (!cursor) setRequests(null);
    } finally {
      setLoadingMore(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function decide(
    { id, merchant, requestedPlan }: RequestRow,
    action: "approve" | "reject",
    paid: PaymentMethod | null
  ) {
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      const answer =
        action === "reject"
          ? {}
          : await confirmPlanChange({
              merchantId: merchant.id,
              merchantName: merchant.businessName,
              planCode: requestedPlan.code,
              paid,
            });
      if (!answer) return;
      await api(`/api/platform/upgrade-requests/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify(answer),
      });
      setNotice(
        action === "approve"
          ? "اعتُمد الطلب وأُسندت الباقة الجديدة — الحدود نافذة فوراً."
          : "رُفض الطلب، ولم يتغير اشتراك التاجر."
      );
      await load();
    } catch (error) {
      setFailure(failureText(error));
    } finally {
      setBusy(false);
    }
  }

  const pending = requests?.filter((request) => request.status === "pending") ?? [];
  const decided = requests?.filter((request) => request.status !== "pending") ?? [];

  return (
    <div className="max-w-[1030px] space-y-4">
      <div className="flex items-center justify-between">
        <SectionLabel icon={ArrowUpCircle}>
          {accountText("upgradeRequests")}
        </SectionLabel>
        <RefreshButton onClick={() => void load()} />
      </div>
      {requests || !failure ? (
        <Notice tone="danger" testId="upgrade-requests-error">
          {failure}
        </Notice>
      ) : (
        <NotRead why={failure} onRetry={() => void load()} testId="upgrade-requests-error" />
      )}
      <Notice tone="success" testId="upgrade-requests-notice">
          {notice}
        </Notice>
      {requests === null && !failure ? (
        <LoadingLine />
      ) : null}
      {requests !== null && pendingCount === 0 ? (
        <p data-testid="upgrade-requests-empty" className="text-sm text-codiq-text-muted">
          لا توجد طلبات قيد المراجعة حالياً.
        </p>
      ) : null}
      {requests !== null && pendingCount > pending.length ? (
        <p className="text-xs font-semibold text-[color:var(--codiq-text-muted)]">
          {num(pendingCount)} طلباً قيد المراجعة — بعضها خارج الصفحة المعروضة.
        </p>
      ) : null}
      <div className="space-y-2">
        {pending.map((request) => (
          <RequestCard key={request.id} request={request} onDecide={decide} busy={busy} />
        ))}
      </div>
      {decided.length > 0 ? (
        <>
          <p className="pt-2 text-xs font-bold text-codiq-text-muted">طلبات محسومة</p>
          <div className="space-y-2">
            {decided.map((request) => (
              <RequestCard key={request.id} request={request} onDecide={decide} busy={busy} />
            ))}
          </div>
        </>
      ) : null}
      <LoadMoreButton
        cursor={nextCursor}
        busy={loadingMore}
        onLoad={(cursor) => void load(cursor)}
        testId="upgrade-requests-more"
      />
    </div>
  );
}
