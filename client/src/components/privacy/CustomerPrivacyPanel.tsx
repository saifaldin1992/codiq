/**
 * ق-505 — «خصوصية الزبائن»: the shoppers who asked for their data to be deleted, and any other
 * customer the merchant deletes himself. Each one is one question, and the server keeps the order
 * numbers and the money.
 */
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { arCustomerPrivacy as words } from "@/i18n/ar-customer-privacy";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { dayFormat } from "@/lib/locale";
import { notifyDone } from "@/lib/notify";
import { CustomerLine } from "./CustomerLine";
import { EraseSheet, type ErasedCustomer } from "./EraseSheet";
import { FindCustomer } from "./FindCustomer";

type Request = {
  id: string;
  createdAt: string;
  customer: ErasedCustomer & { ordersCount: number };
};

function useRequests(store: string) {
  const at = `${store}/privacy/erasure-requests`;
  const [requests, setRequests] = useState<Request[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(() => {
    setFailure(null);
    void dashboardApi<{ requests: Request[] }>(at)
      .then((answer) => setRequests(answer.requests))
      .catch((error) => setFailure(failureText(error)));
  }, [at]);
  useEffect(load, [load]);

  async function decline({ id, customer }: Request) {
    const question = words.declineAsk.replace("{name}", () => customer.fullName);
    const said = { detail: words.declineDetail, confirmLabel: words.decline };
    if (!(await askConfirm(question, said))) return;
    try {
      await dashboardApi(`${store}/privacy/erasure-requests/${id}/decline`, {
        method: "POST",
        body: "{}",
      });
      notifyDone(words.declined);
      load();
    } catch (error) {
      setFailure(failureText(error));
    }
  }
  return { requests, failure, load, decline };
}

export function CustomerPrivacyPanel({ storeSlug }: { storeSlug: string }) {
  const store = `/api/merchant/stores/${encodeURIComponent(storeSlug)}`;
  const asked = useRequests(store);
  const [erasing, setErasing] = useState<ErasedCustomer | null>(null);
  const [round, setRound] = useState(0); // a deletion empties what the search found
  function erased() {
    setErasing(null);
    setRound((count) => count + 1);
    notifyDone(words.erased);
    asked.load();
  }
  return (
    <div className="max-w-[760px] space-y-4" data-testid="customer-privacy">
      <Asked {...asked} onErase={setErasing} />
      <FindCustomer key={round} storeSlug={storeSlug} onErase={setErasing} />
      {erasing ? (
        <EraseSheet
          storeSlug={storeSlug}
          customer={erasing}
          onErased={erased}
          onClose={() => setErasing(null)}
        />
      ) : null}
    </div>
  );
}

type AskedProps = ReturnType<typeof useRequests> & { onErase: (customer: ErasedCustomer) => void };

function Asked({ requests, failure, load, decline, onErase }: AskedProps) {
  return (
    <Card as="section" className="space-y-3">
      <div>
        <h2 className="font-black text-codiq-text">{words.asked}</h2>
        <p className="mt-1 text-sm leading-6 text-codiq-text-muted">{words.askedHint}</p>
      </div>
      {failure ? <NotRead why={failure} onRetry={load} /> : null}
      {!requests && !failure ? <LoadingLine /> : null}
      {requests?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted" data-testid="privacy-none">
          {words.none}
        </p>
      ) : null}
      {requests?.map((request) => (
        <RequestLine
          key={request.id}
          request={request}
          onErase={() => onErase(request.customer)}
          onDecline={() => void decline(request)}
        />
      ))}
    </Card>
  );
}

type LineProps = { request: Request; onErase: () => void; onDecline: () => void };

function RequestLine({ request, onErase, onDecline }: LineProps) {
  const date = dayFormat.format(new Date(request.createdAt));
  return (
    <CustomerLine customer={request.customer} note={words.since.replace("{date}", date)}>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        data-testid="request-erase"
        onClick={onErase}
      >
        {words.erase}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-testid="request-decline"
        onClick={onDecline}
      >
        {words.decline}
      </Button>
    </CustomerLine>
  );
}
