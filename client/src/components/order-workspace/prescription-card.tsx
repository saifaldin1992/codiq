/** The prescription an order waits for: the merchant approves or refuses it (Phase 20B-1). */
import { useState } from "react";
import { CheckCircle2, LoaderCircle, ShieldAlert, XCircle } from "lucide-react";
import { t } from "@/i18n";
import { useMay } from "@/lib/may";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PrescriptionFile } from "./prescription-file";
import { api, basePath, errorMessage, prescriptionBadges } from "./shared";
import type { Order, Scope } from "./shared";

type Decision = "approved" | "rejected";
type Props = {
  order: Order;
  scope: Scope;
  onReviewed: () => Promise<void>;
  onFailure: (words: string) => void;
};

export function PrescriptionCard({ order, scope, onReviewed, onFailure }: Props) {
  const mayDecide = useMay()("orders.update") && scope.kind === "merchant";
  const status = order.prescriptionStatus;
  if (!status) return null;
  const badge = prescriptionBadges[status];
  const url = `${basePath(scope)}/${order.id}/prescription`;
  return (
    <Card as="section" look="lg soft" data-testid="prescription-review-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-codiq-highlight" />
          <h3 className="text-base font-bold text-codiq-text">{t("orderPage.rx")}</h3>
          <Badge className={badge.className}>{badge.label}</Badge>
        </div>
        {mayDecide && status === "pending_review" ? (
          <Review url={url} onReviewed={onReviewed} onFailure={onFailure} />
        ) : null}
      </div>
      <PrescriptionFile hasFile={status !== "pending_upload"} scope={scope} src={url} />
      {status === "rejected" ? (
        <p className="mt-3 text-xs leading-6 text-codiq-danger">{t("orderPage.rx.again")}</p>
      ) : null}
    </Card>
  );
}

function Review({ url, onReviewed, onFailure }: { url: string } & Omit<Props, "order" | "scope">) {
  const [pending, setPending] = useState<Decision | null>(null);
  async function review(decision: Decision) {
    setPending(decision);
    try {
      await api(`${url}/review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      await onReviewed();
    } catch (error) {
      onFailure(errorMessage(error));
    } finally {
      setPending(null);
    }
  }
  const icon = (decision: Decision) => {
    if (pending === decision) return <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" />;
    const Icon = decision === "approved" ? CheckCircle2 : XCircle;
    return <Icon className="ml-1 h-3.5 w-3.5" />;
  };
  return (
    <div className="flex gap-2">
      <Button
        type="button"
        size="sm"
        disabled={pending !== null}
        data-testid="prescription-approve"
        onClick={() => void review("approved")}
        className="bg-codiq-success hover:bg-codiq-success-hover"
      >
        {icon("approved")}
        {t("orderPage.rx.approve")}
      </Button>
      <Button
        type="button"
        size="sm"
        disabled={pending !== null}
        data-testid="prescription-reject"
        onClick={() => void review("rejected")}
        className="bg-codiq-danger-hover hover:bg-codiq-danger-hover"
      >
        {icon("rejected")}
        {t("orderPage.rx.reject")}
      </Button>
    </div>
  );
}
