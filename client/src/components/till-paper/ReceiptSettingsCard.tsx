/** ق-521 — «وصل الكاشير»: set once, with the paper beside it as it will come out. */
import "@/i18n/for-receipt-settings"; // first: its words
import { useEffect, useState } from "react";
import { ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { TextField } from "@/components/ui/field";
import { LoadingLine } from "@/components/ui/loading-line";
import { Notice } from "@/components/ui/notice";
import { SectionLabel } from "@/components/ui/section-label";
import { Switch } from "@/components/ui/switch";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import type { PaperShop, ReceiptSettings } from "./Paper";
import { SaleSlip } from "./SaleSlip";

type Setup = { shop: Omit<PaperShop, "logo"> & { logoUrl: string | null }; cashier: string };
type Reply = Setup & { receipt: ReceiptSettings };

function useReceipt(storeSlug: string) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/pos`;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [receipt, setReceipt] = useState<ReceiptSettings | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dashboardApi<Reply>(`${base}/setup`).then(
      ({ receipt: kept, ...rest }) => {
        setSetup(rest);
        setReceipt(kept);
      },
      (error: unknown) => setFailure(failureText(error))
    );
  }, [base]);
  function change(more: Partial<ReceiptSettings>) {
    setSaved(false);
    setReceipt((prev) => prev && { ...prev, ...more });
  }
  async function save() {
    setBusy(true);
    setFailure(null);
    try {
      const body = JSON.stringify(receipt);
      await dashboardApi(`${base}/receipt`, { method: "PUT", body });
      setSaved(true);
    } catch (error) {
      setFailure(failureText(error));
    } finally {
      setBusy(false);
    }
  }
  return { setup, receipt, failure, saved, busy, change, save };
}

export function ReceiptSettingsCard({ storeSlug }: { storeSlug: string }) {
  const { setup, receipt, failure, saved, busy, change, save } = useReceipt(storeSlug);
  return (
    <Card look="xl" data-testid="receipt-settings">
      <SectionLabel icon={ReceiptText} className="mb-2">
        {t("receipt.title")}
      </SectionLabel>
      <p className="mb-6 text-sm leading-7 text-codiq-text-muted">{t("receipt.hint")}</p>
      <Notice tone="danger" className="mb-5">
        {failure}
      </Notice>
      {!setup || !receipt ? (
        !failure && <LoadingLine />
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_auto]">
          <div className="space-y-5">
            <Choices receipt={receipt} change={change} />
            <Button data-testid="receipt-save" disabled={busy} onClick={() => void save()}>
              {t("receipt.save")}
            </Button>
            <Notice tone="success">{saved && t("receipt.saved")}</Notice>
          </div>
          <Sample setup={setup} receipt={receipt} />
        </div>
      )}
    </Card>
  );
}

type ChoicesProps = {
  receipt: ReceiptSettings;
  change: (more: Partial<ReceiptSettings>) => void;
};
function Choices({ receipt, change }: ChoicesProps) {
  return (
    <>
      <div role="group" aria-label={t("receipt.paper")}>
        <p className="mb-2 text-sm font-semibold">{t("receipt.paper")}</p>
        <div className="flex gap-2">
          {(["80", "58"] as const).map((paper) => (
            <Chip
              key={paper}
              on={receipt.paper === paper}
              data-testid={`receipt-paper-${paper}`}
              onClick={() => change({ paper })}
            >
              {t(paper === "80" ? "receipt.paper80" : "receipt.paper58")}
            </Chip>
          ))}
        </div>
      </div>
      {(["logo", "auto"] as const).map((key) => (
        <label key={key} className="flex items-center justify-between gap-3 text-sm font-semibold">
          {t(key === "logo" ? "receipt.logo" : "receipt.auto")}
          <Switch
            checked={receipt[key]}
            data-testid={`receipt-${key}`}
            onCheckedChange={(on) => change({ [key]: on })}
          />
        </label>
      ))}
      <label className="block space-y-1.5 text-sm font-semibold">
        <span>{t("receipt.foot")}</span>
        <TextField
          data-testid="receipt-foot"
          value={receipt.foot}
          maxLength={60}
          placeholder={t("receipt.footExample")}
          onChange={(event) => change({ foot: event.target.value })}
        />
      </label>
      <p className="text-xs leading-6 text-codiq-text-muted">{t("receipt.where")}</p>
    </>
  );
}

/** Drawn when the card opens, so it does not tick while the merchant is choosing. */
const DRAWN_AT = Date.now();

function Sample({ setup, receipt }: { setup: Setup; receipt: ReceiptSettings }) {
  const lines = [{ name: t("receipt.sampleItem"), quantity: 2, unitPriceIqd: 10_000 }];
  const money = { discountIqd: 1000, totalIqd: 19_000, receivedIqd: 25_000 };
  const slip = { number: "POS-K7M2-1042", at: DRAWN_AT, cashier: setup.cashier, device: "" };
  const shop = { ...setup.shop, logo: setup.shop.logoUrl };
  return (
    <div className="overflow-x-auto">
      <p className="mb-2 text-xs font-semibold text-codiq-text-muted">{t("receipt.sample")}</p>
      <div className="w-fit rounded-lg border border-codiq-border shadow-sm">
        <SaleSlip slip={{ ...slip, ...money, lines }} look={{ shop, receipt }} />
      </div>
    </div>
  );
}
