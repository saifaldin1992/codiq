/** ق-534 — the first step: finding a product, by its name or with the camera, and its count. */
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipTabs } from "@/components/ui/chip";
import { TextField } from "@/components/ui/field";
import { useSettled } from "@/hooks/usePagedRows";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import type { StockCountView } from "@shared/merchant/stock-count";
import { CameraScan } from "./CameraScan";
import type { CountUrls } from "./urls";
import { CountLines, type Saving } from "./CountLines";

const SHOWS = ["all", "left"] as const;
type Props = {
  urls: CountUrls;
  count: StockCountView;
  onCounted: (count: StockCountView) => void;
  onSee: () => Promise<unknown>;
  onCancel: () => void;
};

/** What he looks for: typed, or read by the camera, which looks among everything. */
function useLookup() {
  const [typed, setTyped] = useState("");
  const [show, setShow] = useState<(typeof SHOWS)[number]>("all");
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<string | null>(null);
  const settled = useSettled(typed);
  return {
    ...{ typed, show, setShow, scanning, setScanning },
    query: scanned ?? settled,
    scanned: scanned !== null,
    search: (text: string) => {
      setTyped(text);
      setScanned(null);
    },
    found: (code: string) => {
      setScanning(false);
      setShow("all");
      setTyped(code);
      setScanned(code);
    },
  };
}

function Lookup({ typed, search, scanning, setScanning, ...look }: ReturnType<typeof useLookup>) {
  return (
    <>
      {scanning ? (
        <CameraScan onCode={look.found} onClose={() => setScanning(false)} />
      ) : (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => setScanning(true)}
        >
          {t("shelf.scan")}
        </Button>
      )}
      <TextField
        aria-label={t("shelf.search")}
        placeholder={t("shelf.search")}
        value={typed}
        onChange={(event) => search(event.target.value)}
      />
      <div role="group" aria-label={t("shelf.show")}>
        <ChipTabs
          entries={SHOWS.map((id) => ({ id, label: t(`shelf.${id}`) }))}
          chosen={look.show}
          onChoose={look.setShow}
          testId="count-show"
        />
      </div>
    </>
  );
}

/**
 * ق-555 — the difference is opened once every number he wrote has reached the server, so the list
 * he agrees to is the whole of it. One that was refused keeps him here, beside its box.
 */
function useSaves(onSee: Props["onSee"]) {
  const going = useRef(new Set<Promise<boolean>>());
  const [opening, setOpening] = useState(false);
  const onSaving: Saving = (save) => {
    going.current.add(save);
    void save.finally(() => going.current.delete(save));
  };
  async function see() {
    // A tap on some phones leaves the box open: what is in it is kept first.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setOpening(true);
    const kept = await Promise.all(going.current);
    if (kept.every(Boolean)) await onSee();
    setOpening(false);
  }
  return { onSaving, see, opening };
}

export function Counting({ urls, count, onCounted, onSee, onCancel }: Props) {
  const look = useLookup();
  const { onSaving, see, opening } = useSaves(onSee);
  const { show, query, scanned } = look;
  return (
    <Card as="section" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-codiq-text">{count.categoryName ?? t("shelf.whole")}</h2>
        <Badge tone="accent" data-testid="count-progress">
          {t("shelf.of", { counted: num(count.counted), lines: num(count.lines) })}
        </Badge>
      </div>
      <Lookup {...look} />
      <CountLines
        key={`${show} ${query}`}
        {...{ urls, query, left: show === "left", scanned, onCounted, onSaving }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!count.counted || opening} onClick={() => void see()}>
          {t("shelf.see")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("shelf.cancel")}
        </Button>
      </div>
    </Card>
  );
}
