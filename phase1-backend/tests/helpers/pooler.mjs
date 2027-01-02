/**
 * ق-571 — Neon's pooler, on this machine: the same program (PgBouncer) in the same mode, in front
 * of the test's own Postgres; and the wire to it, which a test puts to sleep.
 *
 * PgBouncer refuses to run as root, so a root shell hands it to `postgres`.
 */
import { spawn } from "node:child_process";
import { chmodSync, chownSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const listening = (port) =>
  new Promise((resolve) => {
    const socket = net.connect(port, "127.0.0.1");
    socket.once("connect", () => resolve(socket.destroy() && true));
    socket.once("error", () => resolve(false));
  });

/** `users`: each role's password, as the pooler signs in to Postgres with it. */
export async function startPooler({ port, postgresUrl, users }) {
  const { hostname, port: behind } = new URL(postgresUrl);
  const home = mkdtempSync(path.join(tmpdir(), "codiq-pooler-"));
  const list = path.join(home, "users.txt");
  const ini = path.join(home, "pooler.ini");
  const lines = Object.entries(users).map(([name, password]) => `"${name}" "${password}"\n`);
  writeFileSync(list, lines.join(""));
  // Neon's own settings, from its documentation (connection pooling → reference).
  writeFileSync(
    ini,
    `[databases]
* = host=${hostname === "localhost" ? "127.0.0.1" : hostname} port=${behind || 5432}
[pgbouncer]
listen_addr = 127.0.0.1
listen_port = ${port}
unix_socket_dir =
auth_type = scram-sha-256
auth_file = ${list}
pool_mode = transaction
max_client_conn = 10000
default_pool_size = 20
max_prepared_statements = 1000
query_wait_timeout = 120
`
  );
  const root = process.getuid?.() === 0;
  if (root) {
    const uid = Number(execFileSync("id", ["-u", "postgres"], { encoding: "utf8" }));
    for (const file of [home, list, ini]) chownSync(file, uid, -1);
  }
  chmodSync(list, 0o600);
  const run = spawn("pgbouncer", ["-q", ...(root ? ["-u", "postgres"] : []), ini], {
    stdio: ["ignore", "ignore", "ignore"],
  });
  let failed = null;
  run.once("error", (error) => (failed = error));
  for (const until = Date.now() + 10_000; !(await listening(port)); ) {
    if (failed || run.exitCode !== null || Date.now() > until)
      throw new Error(`PgBouncer did not start (${failed?.message ?? `exit ${run.exitCode}`})`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return {
    stop() {
      run.kill("SIGINT");
      rmSync(home, { recursive: true, force: true });
    },
  };
}

/** The wire to `target`. Asleep, every connection on it is cut, and the next one waits `wakeMs`. */
export async function startWire(target) {
  const open = new Set();
  let wakeMs = 0;
  const wire = net.createServer((caller) => {
    const answer = net.connect(target, "127.0.0.1");
    open.add(caller);
    caller.on("error", () => {}).on("close", () => {
      open.delete(caller);
      answer.destroy();
    });
    answer.on("error", () => {}).on("close", () => caller.destroy());
    const joined = () => caller.pipe(answer).pipe(caller);
    if (wakeMs) setTimeout(joined, wakeMs);
    else joined();
    wakeMs = 0;
  });
  await new Promise((resolve) => wire.listen(0, "127.0.0.1", resolve));
  return {
    port: wire.address().port,
    sleep(ms) {
      wakeMs = ms;
      for (const caller of open) caller.destroy();
    },
    stop: () => wire.close(),
  };
}
