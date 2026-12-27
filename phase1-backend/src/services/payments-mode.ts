/**
 * Who answers for online payments: nobody, or the test providers (Marketplace M13a). A real
 * provider is one more answer here, chosen by the same variable. Production refuses to start on
 * the test one (config/session-weakness.ts).
 */
export function paymentsMode(): "off" | "fake" {
  return process.env.CODIQ_PAYMENTS_PROVIDER?.trim() === "fake" ? "fake" : "off";
}
