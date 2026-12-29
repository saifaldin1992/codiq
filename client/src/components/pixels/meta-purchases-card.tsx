/**
 * ق-570 — «المشتريات إلى Meta من كودك», between the pixels and the product file: the merchant's key
 * from Meta, and what Meta answered last. Until the platform opens it for his store it isn't shown.
 */
import { LoaderCircle, Save, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PlanGateOf } from "@/components/plans/PlanGate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askDelete } from "@/components/ui/confirm-dialog";
import { TextField } from "@/components/ui/field";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { arIntegrations as words } from "@/i18n/ar-integrations";
import { dayTime } from "@/lib/locale";
import type { PlanSwitches } from "@/lib/plan-switches";
import { useTyped } from "@/lib/use-typed";
import { Field } from "./pixel-fields";
import { useMarketingExtra } from "./use-marketing-extra";

type MetaPurchases = {
  hasKey: boolean;
  testCode: string | null;
  toldAt: string | null;
  refusal: keyof typeof words.tellsRefused | null;
};
type Draft = { key: string; testCode: string };

/** What Meta answered; nothing until there is a key to answer. */
function Answered({ hasKey, toldAt, refusal, pixelOn }: MetaPurchases & { pixelOn: boolean }) {
  if (!hasKey) return null;
  if (!pixelOn)
    return (
      <Notice tone="warning" testId="meta-purchases-needs-pixel">
        {words.tellsNeedsPixel}
      </Notice>
    );
  return (
    <div className="space-y-2">
      <Notice tone="danger" testId="meta-purchases-refused">
        {refusal && words.tellsRefused[refusal]}
      </Notice>
      <p className="text-sm text-codiq-text-secondary" data-testid="meta-purchases-last">
        {toldAt ? `${words.tellsLast}: ${dayTime(toldAt)}` : words.tellsNone}
      </p>
    </div>
  );
}

function Boxes(props: { hasKey: boolean; draft: Draft; write: (patch: Partial<Draft>) => void }) {
  const { hasKey, draft, write } = props;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={words.tellsKey} hint={words.tellsKeyHint}>
        <TextField
          data-testid="meta-key-input"
          value={draft.key}
          onChange={(event) => write({ key: event.target.value })}
          placeholder={hasKey ? words.tellsKeyKept : "EAAG…"}
          autoComplete="off"
          spellCheck={false}
          dir={hasKey && !draft.key ? "rtl" : "ltr"}
        />
      </Field>
      <Field label={words.tellsTest} hint={words.tellsTestHint}>
        <TextField
          data-testid="meta-test-input"
          value={draft.testCode}
          onChange={(event) => write({ testCode: event.target.value })}
          placeholder="TEST12345"
          autoComplete="off"
          dir="ltr"
        />
      </Field>
    </div>
  );
}

function Buttons(props: { busy: boolean; hasKey: boolean; onRemove: () => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      <Button type="submit" disabled={props.busy} data-testid="meta-purchases-save">
        {props.busy ? (
          <LoaderCircle className="h-4 w-4 animate-spin" />
        ) : (
          <Save className="h-4 w-4" />
        )}
        {words.tellsSave}
      </Button>
      {props.hasKey ? (
        <Button
          type="button"
          variant="outline"
          disabled={props.busy}
          onClick={props.onRemove}
          data-testid="meta-key-remove"
        >
          {words.tellsRemove}
        </Button>
      ) : null}
    </div>
  );
}

/** `pixelOn`: his Meta pixel is written and switched on, as saved above. */
export function MetaPurchasesCard(props: {
  storeSlug: string;
  plan: PlanSwitches | null;
  pixelOn: boolean;
}) {
  const { storeSlug, plan, pixelOn } = props;
  const read = useMarketingExtra<MetaPurchases>(storeSlug, "meta-purchases", words.tellsFailed);
  const { answer, failure, busy, send } = read;
  const [key, setKey] = useState("");
  const [testCode, setTestCode] = useTyped(answer?.testCode ?? "");
  if (!answer && !failure) return null;
  const write = (patch: Partial<Draft>) => {
    if (patch.key !== undefined) setKey(patch.key);
    if (patch.testCode !== undefined) setTestCode(patch.testCode);
  };
  async function save(event: FormEvent) {
    event.preventDefault();
    const pasted = key.trim() ? { metaKey: key.trim() } : {};
    if (await send("PUT", { ...pasted, testCode: testCode.trim() || null })) setKey("");
  }
  async function remove() {
    const sure = await askDelete(words.tellsRemoveAsk, words.tellsRemove);
    if (sure) await send("PUT", { metaKey: null });
  }
  return (
    <Card look="xl" className="space-y-4" data-testid="meta-purchases">
      <div className="flex items-center gap-3">
        <IconTile icon={Send} />
        <div>
          <h2 className="font-bold text-codiq-text">{words.tells}</h2>
          <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{words.tellsIntro}</p>
        </div>
      </div>
      <Notice tone="danger" testId="meta-purchases-error">
        {failure}
      </Notice>
      {answer ? (
        <PlanGateOf storeSlug={storeSlug} feature="social_pixels" view={plan}>
          <form onSubmit={(event) => void save(event)} className="space-y-4">
            <Answered {...answer} pixelOn={pixelOn} />
            <Boxes hasKey={answer.hasKey} draft={{ key, testCode }} write={write} />
            <Buttons busy={busy} hasKey={answer.hasKey} onRemove={() => void remove()} />
          </form>
        </PlanGateOf>
      ) : null}
    </Card>
  );
}
