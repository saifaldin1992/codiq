/**
 * Where the database is, and how each caller reaches it (ق-155، ق-571).
 *
 * Neon gives one database two addresses that differ by five letters in the host's first part:
 * `ep-name-123456-pooler.…` goes through its pooler, which hands each TRANSACTION whatever
 * connection is free; without `-pooler` a caller has a connection of its own. The server is many
 * short transactions and takes the first. A migration holds an advisory lock for its whole length
 * and a dump one snapshot, so they take the second — made so here, not trusted to the name of the
 * variable that holds it.
 */
type DatabaseEnvironment = Record<string, string | undefined>;

const NEON = ".neon.tech";
const POOLER = "-pooler";
/** Hosts a connection never leaves the machine to reach. */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isLoopback(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname);
}

/** A copy of the address, or null for a string this file must not silently rewrite. */
function parsed(connectionString: string): URL | null {
  return URL.canParse(connectionString) ? new URL(connectionString) : null;
}

export function isNeonHost(hostname: string): boolean {
  return hostname.endsWith(NEON);
}

/** The address goes through Neon's pooler. */
export function isPooled(connectionString: string): boolean {
  const host = parsed(connectionString)?.hostname ?? "";
  return isNeonHost(host) && host.split(".")[0].endsWith(POOLER);
}

/** The host of a connection of its own; any other host is returned as given. */
export function directHost(hostname: string): string {
  if (!isNeonHost(hostname)) return hostname;
  const [first, ...rest] = hostname.split(".");
  return [first.endsWith(POOLER) ? first.slice(0, -POOLER.length) : first, ...rest].join(".");
}

/** The same database on a connection of its own. An address that is already so is kept as it is. */
export function directDatabaseUrl(connectionString: string): string {
  const url = parsed(connectionString);
  if (!url || !isPooled(connectionString)) return connectionString;
  url.hostname = directHost(url.hostname);
  url.searchParams.delete("pgbouncer");
  return url.toString();
}

/**
 * What Prisma reads in an address and nobody is asked to write there. A database that slept wakes
 * on the first connection, which waits for it instead of failing; and a connection that sat idle
 * is replaced before the five minutes after which the database sleeps and drops it. One that the
 * address already states is kept.
 */
const WAITS = { connect_timeout: "15" };
const THROUGH_THE_POOLER = {
  pgbouncer: "true",
  connection_limit: "10",
  pool_timeout: "20",
  max_idle_connection_lifetime: "240",
};

export function withConnectionSettings(connectionString: string, pooled: boolean): string {
  const url = new URL(connectionString);
  for (const [name, value] of Object.entries({ ...WAITS, ...(pooled ? THROUGH_THE_POOLER : {}) }))
    if (!url.searchParams.has(name)) url.searchParams.set(name, value);
  return url.toString();
}

/** A Neon address as it was copied, with what it needs; any other address as given. */
function completed(connectionString: string): string {
  if (!isNeonHost(parsed(connectionString)?.hostname ?? "")) return connectionString;
  return withConnectionSettings(connectionString, isPooled(connectionString));
}

function configured(environment: DatabaseEnvironment): string {
  const url = environment.CODIQ_POSTGRES_URL ?? environment.DATABASE_URL;
  if (!url)
    throw new Error(
      "Missing required PostgreSQL connection string: CODIQ_POSTGRES_URL or DATABASE_URL"
    );
  if (!url.startsWith("postgresql://") && !url.startsWith("postgres://")) {
    throw new Error("Codiq requires a standard PostgreSQL connection string");
  }
  return url;
}

export function resolveCodiqDatabaseUrl(environment: DatabaseEnvironment = process.env): string {
  return completed(configured(environment));
}

/** For migrations, dumps and restores: always a connection of its own. */
export function resolveCodiqMigrationDatabaseUrl(
  environment: DatabaseEnvironment = process.env
): string {
  return completed(
    directDatabaseUrl(environment.CODIQ_POSTGRES_URL_UNPOOLED ?? configured(environment))
  );
}

/** Which database an address reaches, said the same way by its two addresses: «host/name». */
export function databaseIdentity(connectionString: string): string {
  const { hostname, pathname } = new URL(connectionString);
  return `${directHost(hostname.toLowerCase())}${decodeURIComponent(pathname)}`;
}
