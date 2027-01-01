import { directHost } from "../../src/db/database-url.js";

const TEST_MARKER = /development|test|phase/i;

export function assertSafeTestDatabaseUrl(
  databaseUrl: string | undefined,
  productionDatabaseUrl: string | undefined = process.env.CODIQ_PRODUCTION_DATABASE_URL ??
    process.env.CODIQ_POSTGRES_URL
): string {
  if (!databaseUrl) {
    throw new Error(
      "Refusing database access: CODIQ_TEST_DATABASE_URL is required for isolated integration tests."
    );
  }

  let testUrl: URL;
  try {
    testUrl = new URL(databaseUrl);
  } catch {
    throw new Error(
      "Refusing database access: CODIQ_TEST_DATABASE_URL must be a valid PostgreSQL URL."
    );
  }

  if (!testUrl.protocol.startsWith("postgres")) {
    throw new Error("Refusing database access: CODIQ_TEST_DATABASE_URL must use PostgreSQL.");
  }

  if (productionDatabaseUrl) {
    // ق-571: one database behind both of its hosts, the pooler's and the direct one.
    const productionHost = directHost(new URL(productionDatabaseUrl).hostname);
    if (directHost(testUrl.hostname) === productionHost) {
      throw new Error(
        "Refusing database access: the requested test host matches the configured production host."
      );
    }
  }

  // ق-252: every test database names itself as one, whatever host it is on.
  if (!TEST_MARKER.test(databaseUrl)) {
    throw new Error(
      "Refusing database access: CODIQ_TEST_DATABASE_URL must contain development, test, or phase."
    );
  }

  return databaseUrl;
}
