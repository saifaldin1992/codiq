/**
 * Platform services and availability — services. Split verbatim from PlatformServicesPanel.tsx
 * (review batch 7, ت-٣);
 * PlatformServicesPanel.tsx re-exports what it always exported.
 */
import { t } from "@/i18n";
import { useState, useCallback, useEffect } from "react";
import { type Service, api, type ServiceState, SERVICE_STATE_LABELS, stateTone } from "./shared";
import { SelectField } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { LoadingLine } from "@/components/ui/loading-line";

export function ServicesTab({ notify }: { notify: (message: string, failed?: boolean) => void }) {
  const [services, setServices] = useState<Service[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setServices((await api<{ services: Service[] }>("/api/platform/services")).services);
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تحميل الخدمات.", true);
    }
  }, [notify]);
  useEffect(() => {
    void load();
  }, [load]);

  async function setState(kind: "service" | "capability", code: string, state: ServiceState) {
    setBusy(code);
    try {
      await api(
        `/api/platform/${kind === "service" ? "services" : "capabilities"}/${encodeURIComponent(code)}`,
        { method: "PATCH", body: JSON.stringify({ state }) }
      );
      notify(`حُفظت حالة ${code}: ${SERVICE_STATE_LABELS[state]}.`);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر الحفظ.", true);
    } finally {
      setBusy(null);
    }
  }

  if (!services) return <LoadingLine />;
  return (
    <div className="space-y-4" data-testid="services-tab">
      {services.map((service) => (
        <div
          key={service.code}
          className="rounded-[20px] border border-codiq-border bg-codiq-surface-sunken p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-base font-bold text-codiq-text">
                {service.name}{" "}
                <span className="text-xs font-medium text-codiq-text-muted" dir="ltr">
                  {service.code}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-codiq-text-muted">{service.description}</p>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
              الحالة الافتراضيّة
              <SelectField
                value={service.state}
                disabled={busy === service.code}
                onChange={(event) =>
                  void setState("service", service.code, event.target.value as ServiceState)
                }
                className="w-auto"
                data-testid={`service-state-${service.code}`}
              >
                {(Object.keys(SERVICE_STATE_LABELS) as ServiceState[]).map((state) => (
                  <option key={state} value={state}>
                    {SERVICE_STATE_LABELS[state]}
                  </option>
                ))}
              </SelectField>
            </label>
          </div>
          {service.dependencies.length ? (
            <p className="mt-2 text-[11px] text-codiq-text-muted">
              تعتمد على:{" "}
              {service.dependencies
                .map((d) => `${d.target}${d.note ? ` — ${d.note}` : ""}`)
                .join(" · ")}
            </p>
          ) : null}
          <ul className="mt-3 divide-y divide-codiq-border">
            {service.capabilities.map((capability) => (
              <li
                key={capability.code}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <div>
                  <span className="font-semibold text-codiq-text">{capability.name}</span>{" "}
                  <span className="text-xs text-codiq-text-muted" dir="ltr">
                    {capability.code}
                  </span>
                  <p className="text-xs text-codiq-text-muted">{capability.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge size="sm" className={stateTone(capability.state)}>
                    {SERVICE_STATE_LABELS[capability.state]}
                  </Badge>
                  <SelectField
                    aria-label={t("fieldName.serviceState", { name: capability.name })}
                    value={capability.state}
                    disabled={busy === capability.code}
                    onChange={(event) =>
                      void setState(
                        "capability",
                        capability.code,
                        event.target.value as ServiceState
                      )
                    }
                    fieldSize="sm"
                    className="w-auto"
                    data-testid={`capability-state-${capability.code}`}
                  >
                    {(Object.keys(SERVICE_STATE_LABELS) as ServiceState[]).map((state) => (
                      <option key={state} value={state}>
                        {SERVICE_STATE_LABELS[state]}
                      </option>
                    ))}
                  </SelectField>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
