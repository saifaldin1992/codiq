/**
 * Digital products — the merchant's side, under the product editor: what the product hands over
 * (codes, one per unit, or one content for every buyer), the codes in stock, and pasting more.
 * A refused load (no permission) hides the panel, as the cost panel does.
 */
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { askDelete } from "@/components/ui/confirm-dialog";
import { dashboardApi } from "@/lib/dashboard-api";
import { numberFormat as number } from "@/lib/locale";
import { useTyped } from "@/lib/use-typed";
import { TextAreaField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";

type Kind = "codes" | "content" | null;
type Digital = {
  /** ق-426: selling codes is the platform's switch; what is owed is still delivered. */
  codesOpen: boolean;
  kind: Kind;
  content: string | null;
  codes: { available: number; delivered: number };
  latestCodes: { id: string; code: string }[];
};
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : t("digital.failed");

/** One piece of work at a time, and the sentence it ended with. */
function useRunner() {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Says whether the work was done, so a refused paste stays in its box. */
  async function run(work: () => Promise<string | null>) {
    setBusy(true);
    try {
      setMessage(await work());
      return true;
    } catch (error) {
      setMessage(errorText(error));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { message, busy, run };
}

function useDigital(base: string, productId: string) {
  const url = `${base}/products/${productId}/digital`;
  const [digital, setDigital] = useState<Digital | null>(null);
  const { message, busy, run } = useRunner();
  /** After codes come or go; a reading that fails then leaves the panel as it is. */
  const reload = useCallback(
    () =>
      dashboardApi<{ digital: Digital }>(url)
        .then((data) => setDigital(data.digital))
        .catch(() => undefined),
    [url]
  );
  useEffect(() => {
    setDigital(null);
    void reload();
  }, [reload]);
  const save = (kind: Kind, content: string) =>
    run(async () => {
      const body = JSON.stringify({ kind, content: kind === "content" ? content : null });
      const data = await dashboardApi<{ digital: Digital }>(url, { method: "PUT", body });
      setDigital(data.digital);
      return t("digital.saved");
    });
  const addCodes = (text: string) =>
    run(async () => {
      const codes = text.split("\n").filter((line) => line.trim());
      const result = await dashboardApi<{ added: number; skipped: number }>(`${url}/codes`, {
        method: "POST",
        body: JSON.stringify({ codes }),
      });
      await reload();
      return t("digital.added", { added: result.added, skipped: result.skipped });
    });
  const removeCode = async ({ id, code }: Digital["latestCodes"][number]) => {
    if (!(await askDelete(t("digital.removeAsk", { code })))) return;
    await run(async () => {
      await dashboardApi(`${url}/codes/${id}`, { method: "DELETE" });
      await reload();
      return null;
    });
  };
  return { digital, message, busy, save, addCodes, removeCode };
}

function CodesStock({ panel }: { panel: ReturnType<typeof useDigital> }) {
  const [text, setText] = useState("");
  const { digital, busy } = panel;
  if (!digital) return null;
  return (
    <div className="space-y-2">
      <p data-testid="digital-counts" className="text-xs font-bold text-codiq-text">
        {t("digital.counts", {
          available: number.format(digital.codes.available),
          delivered: number.format(digital.codes.delivered),
        })}
      </p>
      <TextAreaField
        data-testid="digital-codes-input"
        aria-label={t("digital.codesInput")}
        placeholder={t("digital.codesInput")}
        rows={4}
        dir="ltr"
        className="font-mono"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Button
        type="button"
        size="sm"
        disabled={busy || !digital.codesOpen || !text.trim()}
        data-testid="digital-add-codes"
        onClick={() => void panel.addCodes(text).then((done) => done && setText(""))}
      >
        {t("digital.addCodes")}
      </Button>
      {digital.latestCodes.length ? (
        <div className="space-y-1">
          <p className="text-[11px] text-codiq-text-muted">{t("digital.latest")}</p>
          <ul className="max-h-48 divide-y divide-codiq-border overflow-y-auto text-xs">
            {digital.latestCodes.map((code) => (
              <li key={code.id} className="flex items-center justify-between gap-2 py-1">
                <code dir="ltr" className="break-all font-mono">
                  {code.code}
                </code>
                <Button
                  variant="text"
                  type="button"
                  disabled={busy}
                  className="text-codiq-danger"
                  data-testid={`digital-remove-${code.code}`}
                  onClick={() => void panel.removeCode(code)}
                >
                  {t("digital.remove")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

const KINDS: {
  value: Kind;
  key: "digital.kind.none" | "digital.kind.codes" | "digital.kind.content";
}[] = [
  { value: null, key: "digital.kind.none" },
  { value: "codes", key: "digital.kind.codes" },
  { value: "content", key: "digital.kind.content" },
];

function KindChooser(props: {
  productId: string;
  kind: Kind;
  /** Selling codes is open; closed, only the other two can be chosen. */
  open: boolean;
  onChange: (kind: Kind) => void;
}) {
  return (
    <div className="flex flex-wrap gap-3 text-xs">
      {KINDS.map((option) => (
        <label key={option.key} className="flex items-center gap-1.5">
          <input
            type="radio"
            name={`digital-kind-${props.productId}`}
            data-testid={`digital-kind-${option.value ?? "none"}`}
            checked={props.kind === option.value}
            disabled={option.value === "codes" && !props.open}
            onChange={() => props.onChange(option.value)}
          />
          {t(option.key)}
        </label>
      ))}
      {props.open ? null : (
        <span data-testid="digital-codes-closed" className="text-codiq-text-muted">
          {t("digital.codesClosed")}
        </span>
      )}
    </div>
  );
}

const PanelHead = () => (
  <div>
    <h4 className="text-sm font-bold text-codiq-text">{t("digital.title")}</h4>
    <p className="mt-1 text-[11px] text-codiq-text-muted">{t("digital.hint")}</p>
  </div>
);

export function ProductDigitalPanel({ base, productId }: { base: string; productId: string }) {
  const panel = useDigital(base, productId);
  const { digital, busy, message } = panel;
  const [kind, setKind] = useTyped<Kind>(digital?.kind ?? null);
  const [content, setContent] = useTyped(digital?.content ?? "");
  if (!digital) return null;
  return (
    <Card
      as="section"
      look="sm line"
      data-testid={`digital-panel-${productId}`}
      className="mt-3 space-y-3"
    >
      <PanelHead />
      <KindChooser productId={productId} kind={kind} open={digital.codesOpen} onChange={setKind} />
      {kind === "content" ? (
        <TextAreaField
          data-testid="digital-content"
          aria-label={t("digital.content")}
          placeholder={t("digital.content")}
          rows={3}
          maxLength={2000}
          value={content}
          onChange={(event) => setContent(event.target.value)}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          size="sm"
          disabled={busy || (kind === "content" && !content.trim())}
          data-testid="digital-save"
          onClick={() => void panel.save(kind, content)}
        >
          {t("digital.save")}
        </Button>
        {message ? (
          <p data-testid="digital-message" className="text-xs text-codiq-text-secondary">
            {message}
          </p>
        ) : null}
      </div>
      {digital.kind === "codes" ? <CodesStock panel={panel} /> : null}
    </Card>
  );
}
