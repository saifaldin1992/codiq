/** ق-523 — from the count of the drawer to the closed day. */
import { useEffect, useRef, useState } from "react";
import {
  type Day,
  type DayClose,
  type DaySums,
  expectedOf,
} from "@/components/till-paper/DaySheet";
import { dashboardApi, DashboardApiError, failureText } from "@/lib/dashboard-api";
import { optional } from "@/lib/net";
import { wholeNumber } from "@/lib/whole-number";
import type { Desk } from "./use-desk";

export const NOTES = [50_000, 25_000, 10_000, 5_000, 1_000, 500, 250] as const;
type Today = Omit<DaySums, "openingIqd"> & { openingIqd: number | null };

/** What the cashier wrote; an empty box is none. */
function useDrawer() {
  const [counts, setCounts] = useState<string[]>(NOTES.map(() => ""));
  const [opening, setOpening] = useState("");
  const [taken, setTaken] = useState("");
  const [reason, setReason] = useState("");
  return {
    ...{ counts, opening, setOpening, taken, setTaken, reason, setReason },
    setCount: (index: number, typed: string) =>
      setCounts((prev) => prev.map((count, at) => (at === index ? typed : count))),
    takenIqd: wholeNumber(taken) ?? 0,
    countedIqd: NOTES.reduce((sum, note, at) => sum + note * (wholeNumber(counts[at]) ?? 0), 0),
  };
}

/** One request at a time, and what the cashier is told when it does not go through. */
function useAttempt() {
  const [refused, setRefused] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  async function attempt(act: () => Promise<void>, onRefused?: (code: string) => void) {
    if (busy) return;
    setBusy(true);
    setRefused(null);
    setOffline(false);
    try {
      await act();
    } catch (error) {
      if (error instanceof DashboardApiError && error.status === 0) return setOffline(true);
      if (error instanceof DashboardApiError) onRefused?.(error.code);
      setRefused(failureText(error));
    } finally {
      setBusy(false);
    }
  }
  return { refused, offline, busy, attempt };
}

/** The open day as the server has it, once the cashier has counted. */
function useToday(url: string, pending: number) {
  const [firstTime, setFirstTime] = useState(false);
  const [compared, setCompared] = useState<{ today: Today; pending: number } | null>(null);
  useEffect(() => {
    let left = false;
    void optional<{ day: Today }>(url).then(
      (reply) => !left && setFirstTime(reply?.day.openingIqd === null)
    );
    return () => {
      left = true;
    };
  }, [url]);
  async function read() {
    const { day } = await dashboardApi<{ day: Today }>(url, { background: true });
    setFirstTime(day.openingIqd === null);
    setCompared({ today: day, pending });
  }
  // A sale that arrived since changes what the drawer should hold: compare again.
  const today = compared?.pending === pending ? compared.today : null;
  return { firstTime, today, read, forget: () => setCompared(null) };
}

export function useClose({ base, device, queueState }: Desk) {
  const drawer = useDrawer();
  const url = `${base}/pos/day?deviceId=${encodeURIComponent(device?.id ?? "")}`;
  const { firstTime, today, read, forget } = useToday(url, queueState.pending);
  const { attempt, ...state } = useAttempt();
  const [closed, setClosed] = useState<DayClose | null>(null);
  // Pressed again after a lost answer, it is the same close; changed since, it is another.
  const sent = useRef({ body: "", closeId: "" });

  const { takenIqd, countedIqd } = drawer;
  const openingIqd = today?.openingIqd ?? wholeNumber(drawer.opening) ?? 0;
  /** A device closed for the first time is asked what its day began with. */
  const missing = firstTime && !drawer.opening;
  const sums = !missing && today && { ...today, openingIqd };
  const day: Day | null = sums
    ? { ...sums, takenIqd, countedIqd, expectedIqd: expectedOf(sums, takenIqd) }
    : null;

  async function send() {
    if (!day || !device) return;
    const reason = day.expectedIqd === countedIqd ? "" : drawer.reason.trim();
    const facts = { deviceId: device.id, openingIqd, takenIqd, countedIqd, reason };
    const wanted = { ...facts, expectedIqd: day.expectedIqd };
    const body = JSON.stringify(wanted);
    if (sent.current.body !== body) sent.current = { body, closeId: crypto.randomUUID() };
    const { closeId } = sent.current;
    const reply = await dashboardApi<{ close: DayClose }>(`${base}/pos/day/close`, {
      method: "POST",
      body: JSON.stringify({ closeId, ...wanted }),
    });
    setClosed(reply.close);
  }
  const compare = () => attempt(read);
  const close = () => attempt(send, (code) => code === "DAY_CHANGED" && forget());
  return { ...state, drawer, firstTime, missing, day, closed, compare, close };
}

export type CloseView = ReturnType<typeof useClose>;
