/**
 * The foot the two manual forms share (a merchant by the owner, a customer by the merchant): the
 * outcome line, then the submit button. ق-373 found it copied line for line; one copy now.
 */
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";

export type FormNotice = { tone: "success" | "error"; text: string } | null;

export function ManualFormFooter(props: {
  notice: FormNotice;
  pending: boolean;
  label: string;
  busyLabel: string;
}) {
  const { notice, pending } = props;
  return (
    <>
      {notice ? (
        <Notice tone={notice.tone === "success" ? "success" : "danger"}>{notice.text}</Notice>
      ) : null}
      <Button
        disabled={pending}
        className="rounded-xl bg-codiq-accent px-5 text-codiq-on-fill hover:bg-codiq-accent-hover"
      >
        {pending ? props.busyLabel : props.label}
      </Button>
    </>
  );
}
