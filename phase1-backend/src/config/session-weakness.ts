/**
 * The «session» group's two findings, split from environment-report.ts (review 3): a test switch
 * left on in a deployed environment, and a session key shorter than the floor. Both are named when
 * both hold — the first alone used to hide the second until the next run.
 */
/** Security pass 2026-11 — the test switches that must never stay on outside development. */
function testSwitchesLeftOn(
  environment: NodeJS.ProcessEnv
): { names: string[]; consequence: string } | null {
  if ((environment.NODE_ENV ?? "") === "development") return null;
  const names: string[] = [];
  if (environment.CODIQ_ALLOW_OWNER_REGISTRATION?.trim() === "true")
    names.push("CODIQ_ALLOW_OWNER_REGISTRATION");
  // Marketplace M13a: the test payment providers approve whatever the shopper clicks.
  if (environment.CODIQ_PAYMENTS_PROVIDER?.trim() === "fake") names.push("CODIQ_PAYMENTS_PROVIDER");
  // ق-515: the test sender hands codes to nobody, and writes them to a file.
  if (environment.CODIQ_PHONE_CODES_PROVIDER?.trim() === "fake")
    names.push("CODIQ_PHONE_CODES_PROVIDER");
  // ق-551: the sandbox says «sent» and nobody's phone rings.
  if (environment.CODIQ_WHATSAPP_PROVIDER?.trim() === "fake") names.push("CODIQ_WHATSAPP_PROVIDER");
  if (!names.length) return null;
  return {
    names,
    consequence: `مفاتيح اختبار مفعّلة في بيئة منشورة: ${names.join("، ")}. رموز الدخول تُكتب في السجلّ، أو يستطيع أيّ أحد التسجيل مالكاً للمنصّة، أو يُعتمد «الدفع» بضغطة زرّ من مزوّد تجريبيّ. أزلها بعد الاستعمال.`,
  };
}

type Weakness = { names: string[]; consequence: string } | null;

/** Two findings under one group, named together. */
function bothWeaknesses(first: Weakness, second: Weakness): Weakness {
  if (!first || !second) return first ?? second;
  return {
    names: [...first.names, ...second.names],
    consequence: `${first.consequence} ${second.consequence}`,
  };
}

/** ق-231: present is not adequate — a short session key is reported as incomplete. */
function weakSessionSecret(
  environment: NodeJS.ProcessEnv,
  minBytes: number
): { names: string[]; consequence: string } | null {
  const value = environment.SESSION_JWT_SECRET ?? "";
  const bytes = Buffer.byteLength(value, "utf8");
  if (!value || bytes >= minBytes) return null;
  return {
    names: ["SESSION_JWT_SECRET"],
    consequence: `مفتاح توقيع الجلسات ${bytes} بايت — والحدّ ${minBytes} (ASVS 2.10). مفتاحٌ قصير يُكسَر خارج الخادم من رمزٍ واحد ملتقَط، ومن كسره يسكّ جلسةً لأيّ تاجر أو مالك أو زبون. دوّره مع SESSION_JWT_SECRET_PREVIOUS كي لا يخرج أحد: openssl rand -base64 48`,
  };
}

/** What the «session» group reports beyond presence; null when all is well. */
export function sessionWeakness(environment: NodeJS.ProcessEnv, minBytes: number): Weakness {
  return bothWeaknesses(testSwitchesLeftOn(environment), weakSessionSecret(environment, minBytes));
}

/**
 * Owner's decision (2026-12-05): in production a test switch is a refusal to START, not a line in
 * `env:check` someone must remember to read — a server that writes sign-in codes to its log, or
 * lets anyone register as the platform owner, must not serve one request. A staging box that
 * needs them says so explicitly with `CODIQ_ALLOW_TEST_SWITCHES=true`. Null when it may boot.
 * ق-575: the main copy (`CODIQ_ENVIRONMENT=production`) refuses them whatever that says.
 */
export function testSwitchBootRefusal(environment: NodeJS.ProcessEnv): string | null {
  if (environment.NODE_ENV !== "production") return null;
  const mainCopy = environment.CODIQ_ENVIRONMENT?.trim() === "production";
  if (!mainCopy && environment.CODIQ_ALLOW_TEST_SWITCHES?.trim() === "true") return null;
  const on = testSwitchesLeftOn(environment);
  if (!on) return null;
  const how = mainCopy
    ? "Remove them: the main copy takes none."
    : "Remove them, or set CODIQ_ALLOW_TEST_SWITCHES=true on a staging or test server.";
  return `Refusing to start: test switches are on in production (${on.names.join(", ")}). ${how}`;
}
