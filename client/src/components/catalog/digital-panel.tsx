/**
 * Digital products — the merchant's side, under the product editor: what the product hands over
 * (codes, one per unit, or one content for every buyer), the codes in stock, and pasting more.
 * A refused load (no permission) hides the panel, as the cost panel does.
 */
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { dashboardApi } from "@/lib/dashboard-api";
import { numberFormat as number } from "@/lib/locale";

type Kind = "codes" | "content" | null;
type Digital = {
  kind: Kind;
  content: string | null;
  codes: { available: number; delivered: number };
  latestCodes: { id: string; code: string }[];
};

const field = "w-full rounded-xl border border-codiq-border bg-codiq-surface p-2 text-sm";
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : t("digital.failed");

function useDigital(base: string, productId: string) {
  const url = `${base}/products/${productId}/digital`;
  const [digital, setDigital] = useState<Digital | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = useCallback(
    () =>
      dashboardApi<{ digital: Digital }>(url)
        .then((data) => setDigital(data.digital))
        .catch(() => setDigital(null)),
    [url]
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  async function run(work: () => Promise<string | null>) {
    setBusy(true);
    try {
      setMessage(await work());
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }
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
  const removeCode = (codeId: string) =>
    run(async () => {
      await dashboardApi(`${url}/codes/${codeId}`, { method: "DELETE" });
      await reload();
      return null;
    });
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
      <textarea
        data-testid="digital-codes-input"
        aria-label={t("digital.codesInput")}
        placeholder={t("digital.codesInput")}
        rows={4}
        dir="ltr"
        className={`${field} font-mono`}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Button
        type="button"
        size="sm"
        disabled={busy || !text.trim()}
        data-testid="digital-add-codes"
        onClick={() => void panel.addCodes(text).then(() => setText(""))}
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
                <button
                  type="button"
                  disabled={busy}
                  className="shrink-0 text-codiq-danger"
                  onClick={() => void panel.removeCode(code.id)}
                >
                  {t("digital.remove")}
                </button>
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

function KindChooser(props: { productId: string; kind: Kind; onChange: (kind: Kind) => void }) {
  return (
    <div className="flex flex-wrap gap-3 text-xs">
      {KINDS.map((option) => (
        <label key={option.key} className="flex items-center gap-1.5">
          <input
            type="radio"
            name={`digital-kind-${props.productId}`}
            data-testid={`digital-kind-${option.value ?? "none"}`}
            checked={props.kind === option.value}
            onChange={() => props.onChange(option.value)}
          />
          {t(option.key)}
        </label>
      ))}
    </div>
  );
}

export function ProductDigitalPanel({ base, productId }: { base: string; productId: string }) {
  const panel = useDigital(base, productId);
  const { digital, busy, message } = panel;
  const [kind, setKind] = useState<Kind>(null);
  const [content, setContent] = useState("");
  useEffect(() => {
    if (!digital) return;
    setKind(digital.kind);
    setContent(digital.content ?? "");
  }, [digital]);
  if (!digital) return null;
  return (
    <section
      data-testid={`digital-panel-${productId}`}
      className="mt-3 space-y-3 rounded-2xl border border-codiq-border bg-codiq-surface p-4"
    >
      <div>
        <h4 className="text-sm font-bold text-codiq-text">{t("digital.title")}</h4>
        <p className="mt-1 text-[11px] text-codiq-text-muted">{t("digital.hint")}</p>
      </div>
      <KindChooser productId={productId} kind={kind} onChange={setKind} />
      {kind === "content" ? (
        <textarea
          data-testid="digital-content"
          aria-label={t("digital.content")}
          placeholder={t("digital.content")}
          rows={3}
          maxLength={2000}
          className={field}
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
    </section>
  );
}
