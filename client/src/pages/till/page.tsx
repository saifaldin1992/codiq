/**
 * The till — page. Split verbatim from TillPage.tsx (review batch 8, ت-١);
 * TillPage.tsx re-exports what it always exported.
 */
import "@/i18n/for-till"; // first: its words
import { useParams } from "wouter";
import { PrintPaper } from "@/components/till-paper/PrintPaper";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { MonthFull, SaleNotSaved, SessionEnded } from "./Banners";
import { Cart } from "./Cart";
import { CashPanel } from "./CashPanel";
import { DeviceChooser, DevicesFailed, NoDevice } from "./Devices";
import { DonePanel } from "./DonePanel";
import { TillHeader } from "./Header";
import { LeavePanel, NoNetPanel } from "./LeavePanel";
import { Products } from "./Products";
import { QueueDrawer } from "./QueueDrawer";
import { RevokedPanel } from "./RevokedPanel";
import { OthersWaitingBanner } from "./shared";
import { useTillKeys } from "./use-keys";
import { type TillView, useTill } from "./use-till";

export default function TillPage() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const till = useTill(storeSlug ?? "");
  useTillKeys(till);
  return <TillScreen till={till} />;
}

function TillScreen({ till }: { till: TillView }) {
  const { slug, queueState, device, devices, devicesError } = till;

  return (
    <div className="min-h-screen bg-codiq-canvas text-codiq-text">
      <TillHeader till={till} />

      {/* Session-family refusals PAUSE the queue — re-login drains it. Never a
          dead-letter: the sales behind this banner are real money. */}
      <OthersWaitingBanner count={queueState.waitingForOthers} />
      <SessionEnded till={till} />
      <SaleNotSaved till={till} />
      <MonthFull till={till} />

      {/* -------- device loading / error / none -------- */}
      {devices === null && !devicesError && (
        <LoadingSkeleton
          label="جارٍ تحميل أجهزة الكاشير…"
          shape="cards"
          className="mx-auto max-w-[1400px] p-6"
        />
      )}
      <DevicesFailed till={till} />
      {devices !== null && devices.length === 0 && (
        <NoDevice slug={slug} isEmployee={till.isEmployee} />
      )}

      {/* -------- the till itself -------- */}
      {device && (
        <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-start">
          {/* catalog: scan box + grid */}
          <Products till={till} />

          {/* the cart */}
          <Cart till={till} />
        </main>
      )}

      {/* -------- device chooser (one-time, remembered per store) -------- */}
      <DeviceChooser till={till} />

      {/* -------- the cash panel -------- */}
      <CashPanel till={till} />

      {/* -------- revoked: its own state, not an error toast -------- */}
      <RevokedPanel till={till} />

      {/* -------- done: the receipt number, big -------- */}
      <DonePanel till={till} />

      {/* -------- the queue drawer: every ticket, its state, its receipt -------- */}
      <QueueDrawer till={till} />

      <LeavePanel till={till} />
      <NoNetPanel till={till} />
      <PrintPaper job={till.printer.printJob} />
    </div>
  );
}
