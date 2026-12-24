import { CircleAlert, MonitorSmartphone, RefreshCw } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TillDialog } from "./shared";
import { t } from "@/i18n";
import type { TillView } from "./use-till";

/** The devices did not load, and none is kept on this browser. */
export function DevicesFailed({ till: { devicesError, loadDevices } }: { till: TillView }) {
  return (
    devicesError && (
      <div className="mx-auto max-w-[560px] p-6">
        <div className="rounded-2xl bg-codiq-danger-soft p-5 text-sm font-semibold text-codiq-danger">
          <p className="flex items-center gap-2">
            <CircleAlert className="h-4 w-4 shrink-0" /> {devicesError}
          </p>
          <Button
            variant="outline"
            size="sm"
            data-testid="till-devices-retry"
            className="mt-4 gap-2"
            onClick={() => void loadDevices()}
          >
            <RefreshCw className="h-4 w-4" /> إعادة المحاولة
          </Button>
        </div>
      </div>
    )
  );
}

/** No device is paired with this store yet. */
export function NoDevice({ slug, isEmployee }: { slug: string; isEmployee: boolean }) {
  return (
    <div className="mx-auto max-w-[560px] p-6">
      <Card look="xl" className="text-center">
        <MonitorSmartphone className="mx-auto mb-4 h-10 w-10 text-codiq-accent" />
        <h2 className="mb-2 text-lg font-bold">لا يوجد جهاز كاشير مربوط بهذا المتجر</h2>
        <p className="mb-6 text-sm leading-7 text-codiq-text-muted">
          {isEmployee ? (
            t("till.pairAsk")
          ) : (
            <>
              {t("till.pairFirst")} <strong>{t("till.pairWhere")}</strong> {t("till.pairThen")}
            </>
          )}
        </p>
        {isEmployee ? null : (
          <Button asChild className="font-bold">
            <Link
              href={`/merchant/stores/${encodeURIComponent(slug)}/dashboard/settings/pos`}
              data-testid="till-goto-settings"
            >
              فتح الإعدادات
            </Link>
          </Button>
        )}
      </Card>
    </div>
  );
}

/** Which of several paired devices this browser is. */
export function DeviceChooser({
  till: { choosing, devices, done, revoked, chooseDevice },
}: {
  till: TillView;
}) {
  return (
    choosing &&
    (devices?.length ?? 0) > 1 &&
    !done &&
    !revoked && (
      <TillDialog label="اختيار جهاز الكاشير" panel="chooser">
        <h2 className="mb-1 text-lg font-bold">أي جهاز هذا؟</h2>
        <p className="mb-5 text-sm leading-6 text-codiq-text-muted">
          يُحفظ اختيارك على هذا المتصفح، وتغيّره لاحقاً من أعلى الشاشة.
        </p>
        <div className="space-y-2">
          {devices!.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-testid={`till-device-${entry.id}`}
              onClick={() => chooseDevice(entry)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-codiq-border px-4 py-4 text-start transition hover:border-codiq-accent focus-visible:border-codiq-accent focus-visible:outline-none"
            >
              <span className="text-sm font-bold">{entry.label}</span>
              <span
                className="rounded-lg bg-codiq-accent-soft px-2 py-1 text-xs font-bold tracking-widest text-codiq-accent-on-soft"
                dir="ltr"
              >
                {entry.deviceShort}
              </span>
            </button>
          ))}
        </div>
      </TillDialog>
    )
  );
}
