/** ق-497 — one application to sell on Codiq: who stands behind it, and the decisions on it. */
import type { ReactNode } from "react";
import { type SurveyAnswers, SurveyAnswersLine } from "@/components/registration/survey-answers";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";

export type RegistrationRequest = {
  id: string;
  email: string;
  ownerName: string | null;
  phoneNormalized: string | null;
  businessName: string;
  createdAt: string;
  /** Only among the refused; null for a refusal older than its reason (ق-510). */
  refusedFor?: string | null;
  stores: { slug: string; name: string; businessType?: string | null }[];
} & SurveyAnswers;

/** ق-167: a name and a number to call. Both columns are optional: older rows have neither. */
function Contact({ request }: { request: RegistrationRequest }) {
  const { ownerName, phoneNormalized: phone } = request;
  if (!ownerName && !phone) return null;
  return (
    <p
      data-testid={`registration-contact-${request.email}`}
      className="mt-0.5 truncate text-xs text-codiq-text-secondary"
    >
      {ownerName ?? "—"}
      {phone ? (
        <>
          {" · "}
          <a href={`tel:${phone}`} dir="ltr">
            {phone}
          </a>
        </>
      ) : null}
    </p>
  );
}

export function RequestRow(props: { request: RegistrationRequest; children: ReactNode }) {
  const { request } = props;
  return (
    <Card
      look="sm line"
      data-testid={`registration-request-${request.email}`}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-codiq-text">{request.businessName}</p>
        <p className="truncate text-xs text-codiq-text-muted">
          <span dir="ltr">{request.email}</span> · {t("registrations.store")}{" "}
          <span dir="ltr">{request.stores[0]?.slug ?? "—"}</span>
        </p>
        <Contact request={request} />
        {request.refusedFor ? (
          <p className="mt-1 text-xs leading-5 text-codiq-danger">
            {t("registrations.refusedFor", { why: request.refusedFor })}
          </p>
        ) : null}
        <SurveyAnswersLine request={request} email={request.email} />
      </div>
      <div className="flex items-center gap-2">{props.children}</div>
    </Card>
  );
}
