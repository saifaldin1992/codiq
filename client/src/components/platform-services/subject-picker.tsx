/** ق-487 — a service or a feature is chosen, and named, by its name; the code stays inside. */
import "@/i18n/for-subjects"; // first: its words
import { X } from "lucide-react";
import { t } from "@/i18n";
import { Chip } from "@/components/ui/chip";
import { SelectField } from "@/components/ui/field";
import { LOCALE } from "@/lib/locale";
import { useDashboardResource } from "@/lib/use-dashboard-resource";
import type { Service } from "./shared";

type Kind = "service" | "capability" | "any";
type Pick = {
  services: Service[];
  kind: Kind;
  testId: string;
  /** The words over the field; they name it for a screen reader too. */
  label: string;
  labelClass: string;
};

export function useServices() {
  const url = "/api/platform/services";
  const { data } = useDashboardResource<{ services: Service[] }>(url, "");
  return data?.services ?? [];
}

/** The name behind a code; a code the catalogue no longer has is shown as it was written. */
export function subjectName(services: Service[], code: string) {
  const all = services.flatMap((service) => [service, ...service.capabilities]);
  return all.find((entry) => entry.code === code)?.name ?? code;
}

const list = new Intl.ListFormat(LOCALE);
export const subjectNames = (services: Service[], codes: string[]) =>
  list.format(codes.map((code) => subjectName(services, code)));

function Entries({ services, kind }: { services: Service[]; kind: Kind }) {
  const named = ({ code, name }: { code: string; name: string }) => (
    <option key={code} value={code}>
      {name}
    </option>
  );
  if (kind === "service") return services.map(named);
  return services.map((service) => (
    <optgroup key={service.code} label={service.name}>
      {kind === "any" ? (
        <option value={service.code}>{t("subjects.whole", { name: service.name })}</option>
      ) : null}
      {service.capabilities.map(named)}
    </optgroup>
  ));
}

/** One service, or one feature under its service. */
export function SubjectSelect(props: Pick & { value: string; onChange: (code: string) => void }) {
  return (
    <label className="block">
      <span className={props.labelClass}>{props.label}</span>
      <SelectField
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        data-testid={props.testId}
      >
        <option value="">{t("subjects.choose")}</option>
        <Entries services={props.services} kind={props.kind} />
      </SelectField>
    </label>
  );
}

/** Any number of them: each choice adds one, and a press on its name takes it out. */
export function SubjectList(
  props: Omit<Pick, "kind"> & { chosen: string[]; onChange: (codes: string[]) => void }
) {
  const { chosen, services, onChange, ...rest } = props;
  const add = (code: string) => {
    if (code && !chosen.includes(code)) onChange([...chosen, code]);
  };
  return (
    <div className="space-y-2">
      <SubjectSelect {...rest} services={services} kind="any" value="" onChange={add} />
      <div className="flex flex-wrap gap-2 empty:hidden">
        {chosen.map((code) => (
          <Chip
            on
            key={code}
            onClick={() => onChange(chosen.filter((other) => other !== code))}
            aria-label={t("subjects.remove", { name: subjectName(services, code) })}
          >
            {subjectName(services, code)} <X className="h-3 w-3" />
          </Chip>
        ))}
      </div>
    </div>
  );
}
