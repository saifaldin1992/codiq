/**
 * ق-498 — whom an act of the platform's is for: a store or a merchant, found by name in a short
 * list. What the act's route takes (the store's link, the merchant's email) stays inside.
 */
import "@/i18n/for-platform-acts"; // first: its words
import { useEffect, useState } from "react";
import { FoundList, PickedList } from "@/components/platform-market-content-parts";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { usePausedWords } from "@/hooks/usePausedWords";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";

export type Target = { value: string; name: string; detail: string };
type Kind = "store" | "merchant";
const HINT = { store: "target.findStore", merchant: "target.findMerchant" } as const;
const LABEL = { store: "target.store", merchant: "target.merchant" } as const;

/** What matches the words typed, once the typing pauses. */
function useFound(kind: Kind, words: string) {
  const [found, setFound] = useState<Target[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const latest = useLatestOnly();
  useEffect(() => {
    setFailure(null);
    if (!words) {
      setFound(null);
      // What was asked before the box was emptied must not come back into it.
      return void latest(Promise.resolve());
    }
    const query = new URLSearchParams({ kind, q: words });
    latest(dashboardApi<{ targets: Target[] }>(`/api/platform/targets?${query}`))
      .then((body) => setFound(body.targets))
      .catch((error) => setFailure(failureText(error)));
  }, [kind, words, latest]);
  return { found, failure };
}

function TargetSearch(props: { kind: Kind; onPick: (target: Target) => void; testId: string }) {
  const [words, setWords] = useState("");
  const { found, failure } = useFound(props.kind, usePausedWords(words));
  return (
    <div className="space-y-2">
      <TextField
        value={words}
        onChange={(event) => setWords(event.target.value)}
        placeholder={t(HINT[props.kind])}
        aria-label={t(LABEL[props.kind])}
        data-testid={props.testId}
      />
      <Notice tone="danger">{failure}</Notice>
      {found?.length === 0 ? (
        <p className="text-xs text-codiq-text-muted">{t("target.none")}</p>
      ) : null}
      <FoundList
        found={found ?? []}
        keyOf={(target) => target.value}
        nameOf={(target) => `${target.name} · ${target.detail}`}
        onPick={(target) => {
          props.onPick(target);
          setWords("");
        }}
        testPrefix={`${props.testId}-pick`}
      />
    </div>
  );
}

/** One of them: the search until one is chosen, then its name with «تغيير». */
export function TargetPicker(props: {
  kind: Kind;
  target: Target | null;
  onChange: (target: Target | null) => void;
  testId: string;
}) {
  const { target, onChange } = props;
  if (!target) return <TargetSearch kind={props.kind} onPick={onChange} testId={props.testId} />;
  return (
    <p
      className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold"
      data-testid={`${props.testId}-chosen`}
    >
      {target.name}
      <Button variant="text" type="button" onClick={() => onChange(null)}>
        {t("target.change")}
      </Button>
    </p>
  );
}

/** Any number of stores: each choice adds one. */
export function StoresPicker(props: {
  stores: Pick<Target, "value" | "name">[];
  onChange: (stores: Pick<Target, "value" | "name">[]) => void;
  testId: string;
}) {
  const { stores, onChange } = props;
  return (
    <div className="space-y-2">
      <TargetSearch
        kind="store"
        onPick={(store) =>
          onChange(stores.some((one) => one.value === store.value) ? stores : [...stores, store])
        }
        testId={props.testId}
      />
      <PickedList picked={stores} keyOf={(store) => store.value} onChange={onChange} />
    </div>
  );
}
