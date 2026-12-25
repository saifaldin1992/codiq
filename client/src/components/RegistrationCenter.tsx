/**
 * codiq phase 17 — owner registration center: the auto/manual approval policy
 * toggle and the merchant applications (ADR-006): the pending ones, and — ق-497 — the refused,
 * each with its way back to the queue.
 */
import "@/i18n/for-registrations"; // first: its words
import { RegistrationPolicy } from "@/components/RegistrationPolicy";
import { type RegistrationRequest, RequestRow } from "@/components/registration/request-row";
import { useState } from "react";
import { UserCheck } from "lucide-react";
import { RefreshButton } from "@/components/RefreshButton";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { askConfirm, askFirstWhy } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { NotRead } from "@/components/ui/not-read";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { arSharedPieces as words } from "@/i18n/ar-shared-pieces";
import { dashboardApi as api } from "@/lib/dashboard-api";
import { usePaged } from "@/messaging/usePaged";
import { LoadingLine } from "@/components/ui/loading-line";
import { SectionLabel } from "@/components/ui/section-label";
import { Card } from "@/components/ui/card";

type Mode = "auto" | "manual";
const POLICY = {
  auto: { name: words.policyAuto, means: words.policyAutoMeans },
  manual: { name: words.policyManual, means: words.policyManualMeans },
};

function PolicyCard() {
  const read = usePanelRead<Mode>("/api/platform/settings/registration", "mode");
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const mode = read.view;

  const switchMode = (next: Mode) =>
    act(async () => {
      if (next === mode) return;
      setFailure(null);
      const { name, means } = POLICY[next];
      const agreed = await askConfirm(t("registrations.policyAsk", { name }), {
        confirmLabel: t("registrations.policyYes"),
        detail: means,
      });
      if (!agreed) return;
      await api("/api/platform/settings/registration", {
        method: "PUT",
        body: JSON.stringify({ mode: next }),
      });
      read.setView(next);
    });

  return (
    <Card look="xl">
      <SectionLabel icon={UserCheck} className="mb-2">
        سياسة التسجيل الذاتي للتجار
      </SectionLabel>
      <Notice tone="danger" className="mb-3">
        {failure}
      </Notice>
      {read.unread ? <NotRead why={read.unread} onRetry={() => void read.reload()} /> : null}
      {mode === null && !read.unread ? <LoadingLine /> : null}
      {mode ? (
        <RegistrationPolicy mode={mode} busy={busy} onPick={(next) => void switchMode(next)} />
      ) : null}
    </Card>
  );
}

type Decision = "approve" | "reject" | "reopen";
const SAID = {
  approve: "registrations.approved",
  reject: "registrations.refused",
  reopen: "registrations.reopened",
} as const;

function Decisions(props: { of: Shown; busy: boolean; onDecide: (decision: Decision) => void }) {
  const { busy, onDecide } = props;
  if (props.of === "rejected")
    return (
      <Button
        data-testid="registration-reopen"
        size="sm"
        disabled={busy}
        variant="outline"
        onClick={() => onDecide("reopen")}
      >
        {t("registrations.reopen")}
      </Button>
    );
  return (
    <>
      <Button
        data-testid="registration-approve"
        size="sm"
        disabled={busy}
        onClick={() => onDecide("approve")}
        className="bg-codiq-success text-codiq-on-fill hover:bg-codiq-success-hover"
      >
        {t("registrations.accept")}
      </Button>
      <Button
        data-testid="registration-reject"
        size="sm"
        disabled={busy}
        variant="outline"
        onClick={() => onDecide("reject")}
        className="border-codiq-danger-border text-codiq-danger hover:bg-codiq-danger-soft"
      >
        {t("registrations.reject")}
      </Button>
    </>
  );
}

type Shown = "pending" | "rejected";
/** 20-2: anyone may sign up, so these are paged: the pending oldest first, the refused newest. */
const LISTS = {
  pending: "/api/platform/merchants/registration-requests?limit=50",
  rejected: "/api/platform/merchants/registration-requests?status=rejected&limit=50",
};

function Requests() {
  const [shown, setShown] = useState<Shown>("pending");
  const list = usePaged<RegistrationRequest>(LISTS[shown], "requests");
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);

  const decide = (request: RegistrationRequest, action: Decision) =>
    act(async () => {
      setFailure(null);
      setNotice(null);
      const { businessName: name } = request;
      const reason =
        action === "reject" ? await askFirstWhy("registrationReject", name) : undefined;
      if (reason === null) return;
      await api(`/api/platform/merchants/${request.id}/approval`, {
        method: "POST",
        body: JSON.stringify({ action, reason }),
      });
      setNotice(t(SAID[action], { name }));
      await list.reload();
    });

  return (
    <Card look="xl">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {(["pending", "rejected"] as const).map((one) => (
            <Chip
              key={one}
              on={shown === one}
              onClick={() => setShown(one)}
              data-testid={`registrations-${one}`}
            >
              {t(`registrations.${one}`)}
            </Chip>
          ))}
        </div>
        <RefreshButton onClick={() => void list.reload()} />
      </div>
      <Notice tone="danger" className="mb-3">
        {failure ?? list.failure}
      </Notice>
      <Notice tone="success" className="mb-3" testId="registration-notice">
        {notice}
      </Notice>
      {list.rows?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">
          {shown === "pending" ? "لا توجد طلبات معلقة حالياً." : t("registrations.noneRejected")}
        </p>
      ) : null}
      <div className="space-y-2">
        {list.rows?.map((request) => (
          <RequestRow key={request.id} request={request}>
            <Decisions
              of={shown}
              busy={busy}
              onDecide={(decision) => void decide(request, decision)}
            />
          </RequestRow>
        ))}
        <LoadMoreButton
          cursor={list.nextCursor}
          busy={list.busy}
          onLoad={() => void list.more()}
          testId="registration-requests-more"
        />
      </div>
    </Card>
  );
}

export function RegistrationCenter() {
  return (
    <div className="max-w-[860px] space-y-5">
      <PolicyCard />
      <Requests />
    </div>
  );
}
