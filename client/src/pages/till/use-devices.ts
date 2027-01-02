/**
 * ق-132, ق-142 — which paired device this browser is: the only one, the one remembered here, or
 * the one the cashier picks; offline, the one kept after the last successful load.
 */
import { useCallback, useEffect, useState } from "react";
import {
  adoptSeller,
  api,
  type DevicesReply,
  type FullMonth,
  type PosDevice,
  type TillQueue,
} from "./shared";

function remember(key: string, id: string | null) {
  try {
    if (id === null) localStorage.removeItem(key);
    else localStorage.setItem(key, id);
  } catch {
    /* best effort */
  }
}

/** The device this browser was told it is, if it is still paired. */
function remembered(key: string, active: PosDevice[]) {
  try {
    const stored = localStorage.getItem(key);
    return active.find((entry) => entry.id === stored) ?? null;
  } catch {
    return null; // private mode
  }
}

type Shared = { slug: string; queue: TillQueue; freshTicket: () => void; focusScan: () => void };

export function useTillDevices(base: string, { slug, queue, freshTicket, focusScan }: Shared) {
  const deviceStorageKey = `codiq-till-device:${slug}`;
  const [devices, setDevices] = useState<PosDevice[] | null>(null);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [device, setDevice] = useState<PosDevice | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [isEmployee, setIsEmployee] = useState(false);
  const [month, setMonth] = useState<FullMonth | null>(null);

  // The current pairing decides whether a flush 403/404 halts the queue or
  // dead-letters a stale ticket; the cached object makes offline reboots sellable.
  useEffect(() => {
    queue.setActiveDevice(device?.id ?? null);
    if (device) void queue.saveDevice(device);
  }, [device, queue]);

  const loadDevices = useCallback(async () => {
    setDevicesError(null);
    setDevices(null);
    try {
      const data = await api<DevicesReply>(`${base}/pos/devices`);
      adoptSeller(queue, data.seller);
      setIsEmployee(data.seller?.kind === "staff");
      setMonth(data.month ?? null);
      const active = data.devices.filter((entry) => !entry.revokedAt);
      setDevices(active);
      if (!active.length) return;
      const chosen = active.length === 1 ? active[0]! : remembered(deviceStorageKey, active);
      setDevice(chosen);
      setChoosing(!chosen);
    } catch (error) {
      // Offline boot: the device OBJECT cached after the first successful load
      // restores a sellable till; pairing itself stays online-only.
      const owner = await queue.loadOwner();
      queue.setActiveOwner(owner);
      setIsEmployee(owner?.startsWith("staff:") ?? false);
      const cached = await queue.loadDevice<PosDevice>();
      if (cached) {
        setDevices([cached]);
        setDevice(cached);
        setChoosing(false);
        return;
      }
      setDevicesError(error instanceof Error ? error.message : "تعذر تحميل الأجهزة.");
    }
  }, [base, deviceStorageKey, queue]);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  function chooseDevice(entry: PosDevice) {
    setDevice(entry);
    setChoosing(false);
    freshTicket(); // a device change makes the minted ticket a different sale's ticket
    remember(deviceStorageKey, entry.id);
    focusScan();
  }

  /** After a revoke: nothing is remembered, and the new pairing is asked for. */
  function forgetDevice() {
    remember(deviceStorageKey, null);
    setDevice(null);
  }

  const loaded = { devices, devicesError, loadDevices, isEmployee, month };
  return { ...loaded, device, choosing, setChoosing, chooseDevice, forgetDevice };
}
