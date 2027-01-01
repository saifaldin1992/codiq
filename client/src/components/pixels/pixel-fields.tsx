/**
 * «التكاملات» — the boxes of the four ad pixels, in the two groups a plan opens them by (ق-539):
 * Meta and TikTok, then Snap and Google. A group his plan does not open is greyed under its line.
 */
import type { ReactNode } from "react";
import { PlanGateOf } from "@/components/plans/PlanGate";
import { TextField } from "@/components/ui/field";
import { arIntegrations as words } from "@/i18n/ar-integrations";
import type { PlanSwitch, PlanSwitches } from "@/lib/plan-switches";

type PixelIds = Record<
  "metaPixelId" | "tiktokPixelId" | "ga4MeasurementId" | "snapPixelId",
  string | null
>;
export type PixelSettings = PixelIds & { isEnabled: boolean };

export const NO_PIXELS: PixelSettings = {
  metaPixelId: null,
  tiktokPixelId: null,
  ga4MeasurementId: null,
  snapPixelId: null,
  isEnabled: false,
};

type Box = { key: keyof PixelIds; testId: string; label: string; hint: string; sample: string };

const GROUPS: { feature: PlanSwitch; boxes: Box[] }[] = [
  {
    feature: "social_pixels",
    boxes: [
      {
        key: "metaPixelId",
        testId: "pixel-meta-input",
        label: words.meta,
        hint: words.metaHint,
        sample: "1234567890123",
      },
      {
        key: "tiktokPixelId",
        testId: "pixel-tiktok-input",
        label: words.tiktok,
        hint: words.tiktokHint,
        sample: "ABC123DEF456G",
      },
    ],
  },
  {
    feature: "integrations",
    boxes: [
      {
        key: "ga4MeasurementId",
        testId: "pixel-ga4-input",
        label: words.ga4,
        hint: words.ga4Hint,
        sample: "G-ABC123XYZ",
      },
      {
        key: "snapPixelId",
        testId: "pixel-snap-input",
        label: words.snap,
        hint: words.snapHint,
        sample: "5a1b2c3d-1e2f-4a5b-8c6d-7e8f9a0b1c2d",
      },
    ],
  },
];

/** A plan that could not be read shuts nothing here: the server still answers for it. */
const opens = (plan: PlanSwitches | null, feature: PlanSwitch) => !plan || plan.switches[feature];

export const anyPixelOpen = (plan: PlanSwitches | null) =>
  GROUPS.some((group) => opens(plan, group.feature));

/** What is sent on «حفظ»: the ids his plan opens, and nothing about the rest. */
export const openPixels = (plan: PlanSwitches | null, draft: PixelIds) =>
  Object.fromEntries(
    GROUPS.filter((group) => opens(plan, group.feature)).flatMap((group) =>
      group.boxes.map(({ key }) => [key, draft[key]?.trim() || null])
    )
  );

/** A box under its name, with what to write in it. */
export function Field(props: { label: string; hint: string; children: ReactNode }) {
  return (
    <label className="block text-right">
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
        {props.label}
      </span>
      {props.children}
      <span className="mt-1.5 block text-[11px] leading-5 text-codiq-text-muted">{props.hint}</span>
    </label>
  );
}

export function PixelFields(props: {
  storeSlug: string;
  plan: PlanSwitches | null;
  draft: PixelIds;
  write: (patch: Partial<PixelIds>) => void;
}) {
  return GROUPS.map(({ feature, boxes }) => (
    <PlanGateOf key={feature} storeSlug={props.storeSlug} feature={feature} view={props.plan}>
      <div className="grid gap-4 sm:grid-cols-2">
        {boxes.map(({ key, testId, label, hint, sample }) => (
          <Field key={key} label={label} hint={hint}>
            <TextField
              data-testid={testId}
              value={props.draft[key] ?? ""}
              onChange={(event) => props.write({ [key]: event.target.value })}
              placeholder={sample}
              dir="ltr"
            />
          </Field>
        ))}
      </div>
    </PlanGateOf>
  ));
}
