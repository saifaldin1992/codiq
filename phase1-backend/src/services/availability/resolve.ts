/**
 * Availability — resolve. Split verbatim from availability.service.ts
 * (review batch 4, ت-٨); availability.service.ts re-exports what it always exported.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { loadLiveWindows, pickWindowFor } from "../maintenance.service.js";
import { loadOpenIncidents, pickIncidentFor } from "../incidents.service.js";
import { HttpError } from "../../auth/auth.errors.js";
import { flagDecisions } from "../feature-flags.service.js";
import {
  type OverrideState,
  type EffectiveAvailability,
  type DbClient,
  type AvailabilityFacts,
  type ServiceState,
  effectiveState,
  customerMessageFor,
  STATE_LABELS_AR,
} from "./states.js";
import { effectiveStoreState } from "./store-status.js";
import { externalDependencyAvailable, listServiceCatalogue } from "./catalogue.js";

// ─────────────────────────────────────────────────────────── resolving one capability
interface LiveOverride {
  scope: string;
  state: string;
  capabilityId: string | null;
  serviceId: string | null;
}

function pickOverride(
  rows: LiveOverride[],
  scope: string,
  capabilityId: string,
  serviceId: string
): OverrideState | null {
  const inScope = rows.filter((row) => row.scope === scope);
  const specific = inScope.find((row) => row.capabilityId === capabilityId);
  if (specific) return specific.state as OverrideState;
  const wide = inScope.find((row) => row.serviceId === serviceId);
  return wide ? (wide.state as OverrideState) : null;
}

interface AvailabilityAnswer extends EffectiveAvailability {
  capability: string;
  service: string;
  message: string;
  /**
   * ق-250: an open incident that touches the capability WITHOUT blocking it — said, not enforced.
   */
  notice?: { kind: "incident"; title: string; message: string; severity: string };
}

type Tenant = { merchantId: string; storeId?: string | null };

const CAPABILITY = {
  id: true,
  code: true,
  state: true,
  service: {
    select: {
      id: true,
      code: true,
      state: true,
      dependencies: { select: { kind: true, target: true } },
    },
  },
} satisfies Prisma.CapabilitySelect;
type Capability = Prisma.CapabilityGetPayload<{ select: typeof CAPABILITY }>;

/**
 * What an answer rests on besides the capability itself: the merchant's and store's own state,
 * the live overrides, windows and incidents, and the flags. Read once, however many capabilities
 * are asked about (ق-548).
 */
async function groundsFor(codes: string[], tenant: Tenant, client: DbClient) {
  const now = new Date();
  const storeId = tenant.storeId ?? null;
  const [merchant, store, overrides, windows, incidents, flagOf] = await Promise.all([
    client.merchant.findUnique({
      where: { id: tenant.merchantId },
      select: { isActive: true, approvalStatus: true },
    }),
    storeId
      ? client.store.findUnique({
          where: { id: storeId },
          select: { id: true, status: true, statusMessage: true, maintenanceUntil: true },
        })
      : Promise.resolve(null),
    client.availabilityOverride.findMany({
      where: {
        revokedAt: null,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
        OR: [
          { scope: "platform" },
          { scope: "merchant", merchantId: tenant.merchantId },
          ...(storeId ? [{ scope: "store", storeId }] : []),
        ],
      },
      select: { scope: true, state: true, capabilityId: true, serviceId: true },
      orderBy: { createdAt: "desc" },
    }),
    loadLiveWindows(tenant, now, client),
    loadOpenIncidents(client),
    flagDecisions(codes, { merchantId: tenant.merchantId, storeId }, client),
  ]);
  const storeState = store ? await effectiveStoreState(store, now, client) : null;
  return { merchant, overrides, windows, incidents, flagOf, storeState };
}

/** Whether something the service stands on is off. `stateOf` knows the services by their code. */
async function missesDependency(
  { service }: Capability,
  stateOf: (code: string) => string | undefined
): Promise<boolean> {
  for (const { kind, target } of service.dependencies) {
    if (kind === "external") {
      if (!(await externalDependencyAvailable(target))) return true;
    } else if ([undefined, "disabled", "retired"].includes(stateOf(target))) return true;
  }
  return false;
}

/** Hands the facts to the pure resolver, and says the answer in the words the shopper reads. */
function answerFor(
  capability: Capability,
  grounds: Awaited<ReturnType<typeof groundsFor>>,
  dependencyUnavailable: boolean
): AvailabilityAnswer {
  const { merchant, overrides, windows, incidents, storeState } = grounds;
  const relevant = overrides.filter(
    (row) => row.capabilityId === capability.id || row.serviceId === capability.service.id
  );
  const subject = {
    serviceId: capability.service.id,
    serviceCode: capability.service.code,
    capabilityId: capability.id,
    capabilityCode: capability.code,
  };
  const window = pickWindowFor(windows, subject);
  const incident = pickIncidentFor(incidents, subject);
  const facts: AvailabilityFacts = {
    merchantActive: Boolean(merchant?.isActive) && merchant?.approvalStatus === "approved",
    storeStatus: storeState ? storeState.status : null,
    platformOverride: pickOverride(relevant, "platform", capability.id, capability.service.id),
    merchantOverride: pickOverride(relevant, "merchant", capability.id, capability.service.id),
    storeOverride: pickOverride(relevant, "store", capability.id, capability.service.id),
    serviceState: capability.service.state as ServiceState,
    capabilityState: capability.state as ServiceState,
    dependencyUnavailable,
    flag: grounds.flagOf(capability.code),
    maintenanceWindow: window !== null,
    incidentBlocking: incident?.blocks === true,
  };
  const effective = effectiveState(facts);
  // The sentence the shopper reads: the window's own, the incident's own, the merchant's own — else
  // the approved default.
  const message =
    effective.source === "maintenance_window" && window
      ? window.messageAr
      : effective.source === "incident" && incident
        ? incident.publicMessage
        : effective.source === "store" && effective.state === "MAINTENANCE" && storeState?.message
          ? storeState.message
          : customerMessageFor(effective.state);
  return {
    ...effective,
    capability: capability.code,
    service: capability.service.code,
    message,
    ...(incident && !incident.blocks
      ? {
          notice: {
            kind: "incident" as const,
            title: incident.title,
            message: incident.publicMessage,
            severity: incident.severity,
          },
        }
      : {}),
  };
}

/** The one question every gated route asks. */
async function resolveAvailability(code: string, tenant: Tenant): Promise<AvailabilityAnswer> {
  const capability = await prisma.capability.findUnique({ where: { code }, select: CAPABILITY });
  if (!capability)
    throw new HttpError(500, "CAPABILITY_UNKNOWN", `الميزة ${code} ليست في القائمة.`);
  const upstream = capability.service.dependencies.map((dependency) => dependency.target);
  const [grounds, services] = await Promise.all([
    groundsFor([code], tenant, prisma),
    prisma.service.findMany({
      where: { code: { in: upstream } },
      select: { code: true, state: true },
    }),
  ]);
  const stateOf = (service: string) => services.find((row) => row.code === service)?.state;
  return answerFor(capability, grounds, await missesDependency(capability, stateOf));
}

/**
 * The gate a route calls right after its permission guard. 423 rather than 403:
 * the caller IS allowed; the thing is switched off, here, now — and the body
 * says by whom so the screen can say it too.
 */
export async function assertCapabilityAvailable(
  capabilityCode: string,
  tenant: { merchantId: string; id?: string; storeId?: string | null }
): Promise<void> {
  const answer = await resolveAvailability(capabilityCode, {
    merchantId: tenant.merchantId,
    storeId: tenant.storeId ?? tenant.id ?? null,
  });
  if (answer.state === "AVAILABLE") return;
  throw new HttpError(423, "CAPABILITY_UNAVAILABLE", answer.message, {
    capability: answer.capability,
    service: answer.service,
    state: answer.state,
    source: answer.source,
  });
}

/**
 * ق-570: whether the platform offers it to this store, for work that goes on behind a screen. What
 * the store's own state closes (a holiday, a pause) does not count: its orders are still delivered.
 */
export async function capabilityOffered(code: string, tenant: Tenant): Promise<boolean> {
  const { state, source } = await resolveAvailability(code, tenant);
  return state === "AVAILABLE" || source === "store";
}

/** The merchant's screen: every service and capability with its effective state and why. */
export async function merchantServicesView(
  merchantId: string,
  storeId: string,
  client: DbClient = prisma
) {
  const [catalogue, rows] = await Promise.all([
    listServiceCatalogue(client),
    client.capability.findMany({ select: CAPABILITY }),
  ]);
  const capabilityOf = new Map(rows.map((row) => [row.code, row]));
  const stateOf = (code: string) => catalogue.find((service) => service.code === code)?.state;
  const codes = Array.from(capabilityOf.keys());
  const grounds = await groundsFor(codes, { merchantId, storeId }, client);
  const services = [];
  for (const service of catalogue) {
    const capabilities = [];
    for (const capability of service.capabilities) {
      const row = capabilityOf.get(capability.code)!;
      const answer = answerFor(row, grounds, await missesDependency(row, stateOf));
      capabilities.push({
        code: capability.code,
        name: capability.name,
        description: capability.description,
        state: answer.state,
        label: STATE_LABELS_AR[answer.state],
        source: answer.source,
      });
    }
    const worst = capabilities.find((c) => c.state !== "AVAILABLE");
    services.push({
      code: service.code,
      name: service.name,
      description: service.description,
      state: capabilities.every((c) => c.state === "AVAILABLE")
        ? "AVAILABLE"
        : worst
          ? worst.state
          : "AVAILABLE",
      capabilities,
    });
  }
  return services;
}
