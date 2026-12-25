/** ق-505 — a customer who asked by phone or by WhatsApp: found by name or number, then deleted. */
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { arCustomerPrivacy as words } from "@/i18n/ar-customer-privacy";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { CustomerLine } from "./CustomerLine";
import type { ErasedCustomer } from "./EraseSheet";

type Found = ErasedCustomer & { ordersCount: number };
type Props = { storeSlug: string; onErase: (customer: ErasedCustomer) => void };

export function FindCustomer({ storeSlug, onErase }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Found[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  async function search(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const asked = new URLSearchParams({ q: text.trim(), limit: "10" });
      const at = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/customers?${asked}`;
      setFound((await dashboardApi<{ customers: Found[] }>(at)).customers);
    } catch (error) {
      setFailure(failureText(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card as="section" className="space-y-3" data-testid="privacy-find">
      <div>
        <h2 className="font-black text-codiq-text">{words.find}</h2>
        <p className="mt-1 text-sm leading-6 text-codiq-text-muted">{words.findHint}</p>
      </div>
      <form onSubmit={(event) => void search(event)} className="flex gap-2">
        <TextField
          aria-label={words.search}
          placeholder={words.search}
          data-testid="privacy-search"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" disabled={busy || !text.trim()} data-testid="privacy-search-go">
          {words.searchButton}
        </Button>
      </form>
      <Notice tone="danger">{failure}</Notice>
      {found?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{words.notFound}</p>
      ) : null}
      {found?.map((customer) => (
        <CustomerLine key={customer.id} customer={customer}>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            data-testid="privacy-erase"
            onClick={() => onErase(customer)}
          >
            {words.erase}
          </Button>
        </CustomerLine>
      ))}
    </Card>
  );
}
