/** ق-538 — one agency on the owner's desk: a paper to answer, or a badge to take back. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { DateField } from "@/components/ui/date-field";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { arAgencyDesk as words } from "@/i18n/ar-agency-desk";
import { agencyPaperUrl, answerAgency, type Agency, type AgencyAnswer } from "@/lib/brand-agencies";
import { dayForDisplay } from "@/lib/baghdad-time";
import { day } from "@/lib/locale";
import { notifyDone } from "@/lib/notify";

const both = (text: string, { brandName, store }: Agency) =>
  text.replace("{brand}", brandName).replace("{store}", store.name);
const DONE = {
  approve: words.approvedNow,
  reject: words.rejectedNow,
  withdraw: words.withdrawnNow,
} as const;

function Facts({ agency, waits }: { agency: Agency; waits: boolean }) {
  const { ownerName, phone } = agency.store.merchant;
  return (
    <>
      <p className="font-black text-codiq-text">
        {agency.brandName} · {agency.store.name}
      </p>
      <p className="text-xs text-codiq-text-muted">
        {words.merchant.replace("{name}", ownerName ?? "—").replace("{phone}", phone ?? "—")}
        {" · "}
        {waits
          ? words.sentAt.replace("{date}", day(agency.createdAt))
          : words.until.replace("{date}", day(dayForDisplay(agency.endsOn)))}
      </p>
      {agency.nameNow.trim().toLowerCase() === agency.brandName.trim().toLowerCase() ? null : (
        <Notice tone="warning" size="sm">
          {words.renamed.replace("{name}", agency.nameNow)}
        </Notice>
      )}
    </>
  );
}

function Paper({ agency }: { agency: Agency }) {
  const url = agencyPaperUrl(agency.id);
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block md:w-56 md:shrink-0">
      <img
        loading="lazy"
        src={url}
        alt={both(words.paper, agency)}
        className="max-h-64 w-full rounded-2xl border border-codiq-border object-contain"
      />
    </a>
  );
}

function useAnswer(agency: Agency, onAnswered: () => void) {
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const answer = async (given: AgencyAnswer) => {
    setFailure(null);
    if (!(await act(() => answerAgency(agency.id, given)))) return;
    notifyDone(DONE[given.decision]);
    onAnswered();
  };
  const withdraw = async (note: string) => {
    const sure = { confirmLabel: words.withdraw, detail: words.withdrawDetail };
    if (await askConfirm(both(words.withdrawAsk, agency), sure))
      await answer({ decision: "withdraw", note });
  };
  return { busy, failure, answer, withdraw };
}

type Props = { agency: Agency; waits: boolean; onAnswered: () => void };

function EndsOn({ value, onChange }: { value: string; onChange: (day: string) => void }) {
  return (
    <label className="grid max-w-56 gap-1 text-xs font-bold text-codiq-text-muted">
      {words.endsOn}
      <DateField
        type="date"
        data-testid="agency-ends"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function AnswerForm({ agency, waits, onAnswered }: Props) {
  const [note, setNote] = useState("");
  const [endsOn, setEndsOn] = useState(agency.endsOn);
  const { busy, failure, answer, withdraw } = useAnswer(agency, onAnswered);
  const refuse = () => (waits ? answer({ decision: "reject", note }) : withdraw(note));
  return (
    <>
      {waits ? <EndsOn value={endsOn} onChange={setEndsOn} /> : null}
      <TextField
        data-testid="agency-note"
        aria-label={words.note}
        placeholder={words.note}
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <Notice tone="danger">{failure}</Notice>
      <div className="flex flex-wrap gap-2">
        {waits ? (
          <Button
            data-testid="agency-approve"
            disabled={busy || !endsOn}
            onClick={() => void answer({ decision: "approve", endsOn })}
          >
            {words.approve}
          </Button>
        ) : null}
        <Button
          variant="outline"
          data-testid="agency-refuse"
          className="text-codiq-danger"
          disabled={busy || !note.trim()}
          onClick={() => void refuse()}
        >
          {waits ? words.reject : words.withdraw}
        </Button>
      </div>
    </>
  );
}

export function AgencyCard(props: Props) {
  const { agency, waits } = props;
  return (
    <li
      data-testid={`agency-${agency.store.slug}-${agency.brandName}`}
      className="flex flex-col gap-4 py-4 md:flex-row"
    >
      {waits ? <Paper agency={agency} /> : null}
      <div className="min-w-0 flex-1 space-y-2 text-sm">
        <Facts agency={agency} waits={waits} />
        <AnswerForm {...props} />
      </div>
    </li>
  );
}
