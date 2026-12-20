/**
 * The groups that answer «is anything watching?» — split out of environment-report.ts (ق-324).
 * Neither is required in a deployment: without them the platform is blind, not broken.
 */
import type { EnvironmentGroup } from "./environment-report.js";

export const OBSERVABILITY_GROUPS: EnvironmentGroup[] = [
  {
    /**
     * ق-235 — the reporter that lives outside.
     *
     * `requiredInDeployment` is FALSE, deliberately: a deployment without error
     * reporting is degraded, not broken, and making it a boot-blocker would be
     * the same mistake ق-231 refused — a fix that takes a live platform down on
     * the day it ships. But it is listed, so `pnpm env:check` and `/ready` can
     * answer «is anything watching?» — which on 2026-09-09 nothing could, and
     * the outage ran for two days.
     */
    key: "observability",
    consequence:
      "لا شيء يُبلّغ عن أعطال الخادم من خارجه — انقطاعٌ كالذي جرى في 2026-09-09 يمرّ صامتاً حتى يشتكي تاجر.",
    required: ["SENTRY_DSN"],
    requiredInDeployment: false,
  },
  {
    // ق-324: where request and job spans go (OTLP/HTTP, https). observability/tracing.ts.
    key: "tracing",
    consequence: "لا تتبّع لزمن الطلبات والمهامّ — بطءٌ في مسارٍ ما لا يُرى إلّا من السجلّات.",
    required: ["CODIQ_OTEL_ENDPOINT"],
    optional: ["CODIQ_OTEL_HEADERS", "CODIQ_OTEL_SAMPLE_RATIO"],
    requiredInDeployment: false,
  },
  {
    // ق-334: Cloudflare for SaaS — where a merchant's own domain points, and the token that
    // asks for its certificate. store-domains/cloudflare.ts.
    key: "customDomains",
    consequence: "لا يستطيع التاجر ربط نطاقه الخاصّ — يبقى متجره على عنوان المنصّة فقط.",
    required: ["CODIQ_CUSTOM_DOMAIN_TARGET", "CODIQ_CF_SAAS_ZONE_ID", "CODIQ_CF_SAAS_API_TOKEN"],
    requiredInDeployment: false,
  },
];
