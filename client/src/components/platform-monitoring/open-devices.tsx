/** ق-529 — the devices the owner and his team are signed in on, and signing them out. */
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { deviceName } from "@/lib/device-name";
import { ago } from "@/lib/when-words";
import { Part, Row, Rows } from "./pieces";
import type { OpenDevice } from "./sign-in-types";

function Device({ of, busy, end }: { of: OpenDevice; busy: boolean; end: () => void }) {
  const used = of.current
    ? t("monitor.usedNow")
    : t("monitor.lastUsed", { when: ago(of.lastSeenAt ?? of.createdAt) });
  return (
    <Row
      testId="open-device"
      title={of.name ?? t("monitor.you")}
      lines={[deviceName(of.userAgent), used]}
      end={
        of.current ? (
          <Badge tone="accent">{t("monitor.thisDevice")}</Badge>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={end}
            data-testid="device-end"
          >
            {t("monitor.endDevice")}
          </Button>
        )
      }
    />
  );
}

export function OpenDevices(props: { devices: OpenDevice[]; reload: () => Promise<unknown> }) {
  const [failure, setFailure] = useState<string | null>(null);
  const [allGone, setAllGone] = useState(false);
  const { busy, act } = useAct(setFailure);
  const end = (which: string) =>
    act(async () => {
      setFailure(null);
      await dashboardApi(`/api/platform/monitoring/devices/${which}`, { method: "POST" });
      await props.reload();
    });
  const endAll = async () => {
    const yes = await askConfirm(t("monitor.endAllAsk"), {
      confirmLabel: t("monitor.endAllYes"),
      detail: t("monitor.endAllDetail"),
      destructive: true,
    });
    if (yes) setAllGone(await end("end-others"));
  };
  return (
    <Part title={t("monitor.devices")} testId="open-devices">
      <p className="-mt-2 mb-3 text-xs text-codiq-text-muted">{t("monitor.devicesHint")}</p>
      <Rows>
        {props.devices.map((one) => (
          <Device key={one.id} of={one} busy={busy} end={() => void end(`${one.id}/end`)} />
        ))}
      </Rows>
      <div className="mt-4 space-y-3">
        <Notice tone="danger">{failure}</Notice>
        <Notice tone="success">{allGone ? t("monitor.endedAll") : null}</Notice>
        {props.devices.length > 1 ? (
          <Button
            variant="outline"
            className="w-full"
            disabled={busy}
            onClick={() => void endAll()}
            data-testid="devices-end-all"
          >
            {t("monitor.endAll")}
          </Button>
        ) : null}
      </div>
    </Part>
  );
}
