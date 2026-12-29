/** «السلات المتروكة»: the switch of the reminder, its window and its coupon (D-24). */
import { useState } from "react";
import { Save, TicketPercent } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { SelectField, } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";
import type { CouponOption, Settings } from "./abandoned-carts-types";

type Change = { enabled?: boolean; windowHours?: number; recoveryCouponId?: string | null };
type Props = {
  settings: Settings;
  coupons: CouponOption[];
  busy: boolean;
  save: (next: Change) => void;
};

const LABEL = "mb-1.5 block text-xs font-bold text-codiq-text-secondary";

function SaveButton(props: { busy: boolean; testId: string; onSave: () => void }) {
  return (
    <Button
      type="button"
      disabled={props.busy}
      data-testid={props.testId}
      variant="outline"
      onClick={props.onSave}
    >
      <Save className="ml-1 h-3.5 w-3.5" />
      {t("recovery.save")}
    </Button>
  );
}

function RecoveryWindow({ settings, busy, save }: Props) {
  const [hours, setHours] = useState(String(settings.windowHours));
  return (
    <label className="block text-right">
      <span className={LABEL}>{t("recovery.window")}</span>
      <div className="flex gap-2">
        <NumberField
          data-testid="abandoned-window"
          min={1}
          max={72}
          value={hours}
          onChange={(event) => setHours(event.target.value)}
        />
        <SaveButton
          {...{ busy }}
          testId="abandoned-window-save"
          onSave={() => save({ windowHours: Number(hours) })}
        />
      </div>
    </label>
  );
}

function RecoveryCoupon({ settings, coupons, busy, save }: Props) {
  const [coupon, setCoupon] = useState(settings.recoveryCouponId ?? "");
  return (
    <label className="block text-right">
      <span className={LABEL}>
        <TicketPercent className="ml-1 inline h-3.5 w-3.5" />
        {t("recovery.coupon")}
      </span>
      <div className="flex gap-2">
        <SelectField
          data-testid="abandoned-coupon"
          value={coupon}
          onChange={(event) => setCoupon(event.target.value)}
        >
          <option value="">{t("recovery.noCoupon")}</option>
          {coupons.map((one) => (
            <option key={one.id} value={one.id}>
              {one.code}
            </option>
          ))}
        </SelectField>
        <SaveButton
          {...{ busy }}
          testId="abandoned-coupon-save"
          onSave={() => save({ recoveryCouponId: coupon || null })}
        />
      </div>
      {settings.recoveryCouponCode ? (
        <span className="mt-1.5 block text-[11px] text-codiq-text-muted">
          {t("recovery.couponNow")} <b dir="ltr">{settings.recoveryCouponCode}</b>{" "}
          {settings.recoveryCouponActive === false ? t("recovery.couponOff") : ""}
        </span>
      ) : null}
    </label>
  );
}

export function RecoverySettings(props: Props) {
  const { settings, busy, save } = props;
  return (
    <div className="space-y-4">
      {!settings.masterEnabled ? (
        <p className="rounded-2xl bg-codiq-warning-soft px-4 py-3 text-xs font-semibold leading-6 text-codiq-warning">
          {t("recovery.masterOff")}
        </p>
      ) : null}
      <label className="flex items-center justify-between rounded-2xl bg-codiq-surface-sunken px-4 py-3">
        <span className="text-sm font-bold text-codiq-text">{t("recovery.enable")}</span>
        <input
          data-testid="abandoned-enable"
          type="checkbox"
          className="h-5 w-5 accent-codiq-accent"
          checked={settings.enabled}
          disabled={busy}
          onChange={(event) => save({ enabled: event.target.checked })}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <RecoveryWindow {...props} />
        <RecoveryCoupon {...props} />
      </div>
    </div>
  );
}
