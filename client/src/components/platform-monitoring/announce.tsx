/** ق-529 — telling the merchants of a fault, and that it is over: by the owner's press alone. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { hasWords, t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { askReach } from "@/lib/ask-reach";
import { dashboardApi } from "@/lib/dashboard-api";
import { faultWord } from "./fault-word";
import type { Announced, OpenCase, StatusView } from "./status-types";

const ADDRESS = "/api/platform/monitoring/announcements";
type Show = (status: StatusView) => void;

const post = (url: string, body: object) =>
  dashboardApi<{ status: StatusView }>(url, { method: "POST", body: JSON.stringify(body) });

/** `gone` is a fault that ended by itself while the merchants still read of it. */
export function TellOver(props: { announced: Announced; gone?: boolean; show: Show }) {
  const { id, title } = props.announced;
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const over = () =>
    act(async () => {
      props.show((await post(`${ADDRESS}/${id}/over`, { message: t("monitor.overSay") })).status);
    });
  return (
    <div className="space-y-3" data-testid="fault-told">
      <Notice tone={props.gone ? "warning" : "success"}>
        {props.gone ? t("monitor.toldOver", { name: title }) : t("monitor.told")}
      </Notice>
      <Notice tone="danger">{failure}</Notice>
      <Button
        className="w-full"
        disabled={busy}
        onClick={() => void over()}
        data-testid="tell-over"
      >
        {t("monitor.over")}
      </Button>
    </div>
  );
}

export function Announce({ of, show }: { of: OpenCase; show: Show }) {
  const title = t(faultWord(of));
  const ready = `${faultWord(of)}.say` as MessageKey;
  const [words, setWords] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  // A fault no merchant meets has nothing to say to them.
  if (!hasWords(ready)) return null;
  const tell = () =>
    act(async () => {
      setFailure(null);
      const question = t("monitor.announceAsk", { name: title });
      if (!(await askReach(question, t("monitor.announceNow")))) return;
      show((await post(ADDRESS, { subject: of.subject, title, message: words })).status);
    });
  if (words === null)
    return (
      <Button className="w-full" onClick={() => setWords(t(ready))} data-testid="announce">
        {t("monitor.announce")}
      </Button>
    );
  return (
    <div className="space-y-3">
      <label className="block space-y-1.5 text-sm font-bold text-codiq-text">
        {t("monitor.announceWords")}
        <TextAreaField
          rows={3}
          maxLength={300}
          value={words}
          onChange={(event) => setWords(event.target.value)}
          data-testid="announce-words"
        />
      </label>
      <Notice tone="danger">{failure}</Notice>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || words.trim().length < 3}
          onClick={() => void tell()}
          data-testid="announce-now"
        >
          {t("monitor.announceNow")}
        </Button>
        <Button variant="outline" onClick={() => setWords(null)}>
          {t("monitor.back")}
        </Button>
      </div>
    </div>
  );
}
