/**
 * ق-505 — the one question before a customer's data is deleted: what goes, what stays, and that
 * there is no way back. A refusal (an open order, a market shopper) is said in the sheet itself.
 */
import { useState } from "react";
import { Check, X, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { arCustomerPrivacy as words } from "@/i18n/ar-customer-privacy";
import { dashboardApi, failureText } from "@/lib/dashboard-api";

export type ErasedCustomer = { id: string; fullName: string; phone: string | null };
type Props = {
  storeSlug: string;
  customer: ErasedCustomer;
  onErased: () => void;
  onClose: () => void;
};

export function EraseSheet({ storeSlug, customer, onErased, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function erase() {
    setBusy(true);
    setFailure(null);
    try {
      const at = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/customers`;
      await dashboardApi(`${at}/${customer.id}/erase`, { method: "POST", body: "{}" });
      onErased();
    } catch (error) {
      setFailure(failureText(error));
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent data-testid="erase-sheet" showCloseButton={false}>
        <DialogHeader className="text-right sm:text-right">
          <DialogTitle className="leading-7">{words.title}</DialogTitle>
          <DialogDescription>
            <bdi>{customer.fullName}</bdi> <bdi dir="ltr">{customer.phone}</bdi>
          </DialogDescription>
        </DialogHeader>
        <Fate
          title={words.goes}
          lines={[words.goesWho, words.goesTalk, words.goesNotes]}
          icon={X}
          tone="bg-codiq-danger-soft text-codiq-danger"
        />
        <Fate
          title={words.stays}
          lines={[words.staysOrders, words.staysSales]}
          icon={Check}
          tone="bg-codiq-success-soft text-codiq-success"
        />
        <Notice tone="warning">{words.noWayBack}</Notice>
        <Notice tone="danger" testId="erase-failure">
          {failure}
        </Notice>
        <Button
          type="button"
          variant="destructive"
          data-testid="erase-confirm"
          disabled={busy}
          onClick={() => void erase()}
        >
          {busy ? words.working : words.yes}
        </Button>
        <Button type="button" variant="outline" autoFocus disabled={busy} onClick={onClose}>
          {words.back}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function Fate(props: { title: string; lines: string[]; icon: LucideIcon; tone: string }) {
  const Icon = props.icon;
  return (
    <section className={`rounded-2xl p-4 text-sm ${props.tone}`}>
      <h3 className="font-black">{props.title}</h3>
      <ul className="mt-1.5 space-y-1">
        {props.lines.map((line) => (
          <li key={line} className="flex items-center gap-2">
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> {line}
          </li>
        ))}
      </ul>
    </section>
  );
}
