/**
 * ق-521 — printing at the till, with or without a connection: the store as the paper names it and
 * the device's own count of receipts, both kept on this device.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { PaperLook, PaperShop, ReceiptSettings } from "@/components/till-paper/Paper";
import type { PrintJob } from "@/components/till-paper/PrintPaper";
import { SaleSlip } from "@/components/till-paper/SaleSlip";
import { fetchFile, optional } from "@/lib/net";
import type { QueueRecord } from "@/lib/till-queue";
import { slipOf } from "./sale";
import type { PosDevice, TillQueue } from "./shared";

type Setup = {
  cashier: string;
  mayReturn?: boolean;
  shop: PaperShop & { logoUrl: string | null };
  receipt: ReceiptSettings;
  lastNumbers: Record<string, number>;
};
/** The first receipt of a device is 1001: a number read out loud has four digits from the start. */
const BEFORE_FIRST = 1000;
const PLAIN: ReceiptSettings = { paper: "80", logo: false, auto: false, foot: "" };

function asDataUrl(file: Blob) {
  return new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

const logoFile = (url: string) => fetchFile(url, { background: true }).catch(() => null);

/** What this device kept of the last time, then the server's answer with the logo's own bytes. */
async function readSetup(base: string, queue: TillQueue, keep: (setup: Setup) => void) {
  const kept = await queue.loadDevice<Setup>("setup");
  if (kept) keep(kept);
  const setup = await optional<Setup>(`${base}/pos/setup`);
  if (!setup) return;
  const { logoUrl } = setup.shop;
  const same = kept?.shop.logoUrl === logoUrl && kept?.shop.logo;
  const picture = logoUrl && !same ? await logoFile(logoUrl) : null;
  setup.shop.logo = same || (picture && (await asDataUrl(picture)));
  void queue.saveDevice(setup, "setup");
  keep(setup);
}

/** The next number of this device; two tabs of one till never take the same one. */
function useNumbers(queue: TillQueue, device: PosDevice | null, setup: Setup | null) {
  const last = useRef<{ ticketId: string; number: number } | null>(null);
  return async function take(ticketId: string): Promise<number> {
    // The same sale tried again keeps the number it has.
    if (last.current?.ticketId === ticketId) return last.current.number;
    const key = `receipt:${device?.id}`;
    const next = async () => {
      const kept = (await queue.loadDevice<number>(key)) ?? BEFORE_FIRST;
      const known = setup?.lastNumbers[device?.id ?? ""] ?? BEFORE_FIRST;
      const number = Math.max(kept, known, last.current?.number ?? 0) + 1;
      await queue.saveDevice(number, key);
      return number;
    };
    const locks = navigator.locks;
    const number = await (locks ? locks.request(`codiq-till-number:${key}`, next) : next());
    last.current = { ticketId, number };
    return number;
  };
}

type Needs = { base: string; slug: string; queue: TillQueue; device: PosDevice | null };

export function useTillPrint({ base, slug, queue, device }: Needs) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [job, setJob] = useState<PrintJob | null>(null);
  useEffect(() => {
    let left = false;
    void readSetup(base, queue, (read) => !left && setSetup(read));
    return () => {
      left = true;
    };
  }, [base, queue]);

  const takeNumber = useNumbers(queue, device, setup);
  const shop = setup?.shop ?? { name: slug, address: null, phone: null, logo: null };
  const look: PaperLook = { shop, receipt: setup?.receipt ?? PLAIN };
  const print = useCallback(
    (paper: PrintJob["paper"]) => setJob((prev) => ({ id: (prev?.id ?? 0) + 1, paper })),
    []
  );
  return {
    look,
    cashier: setup?.cashier ?? "",
    mayReturn: setup?.mayReturn ?? false,
    takeNumber,
    print,
    printSale: (record: QueueRecord) => print(<SaleSlip slip={slipOf(record)} look={look} />),
    printJob: job,
  };
}
