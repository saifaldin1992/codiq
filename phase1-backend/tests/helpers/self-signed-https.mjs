/**
 * An https server on a free local port with a throwaway self-signed certificate — the suites trust
 * it by NODE_TLS_REJECT_UNAUTHORIZED=0. `answer(request, body)` returns the status to reply with.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

function throwawayCertificate() {
  const dir = mkdtempSync(join(tmpdir(), "codiq-https-"));
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-nodes",
      "-keyout",
      join(dir, "key.pem"),
      "-out",
      join(dir, "cert.pem"),
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
    ],
    { stdio: "ignore" }
  );
  return { key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")) };
}

/** The same server, but `handle(request, response)` writes the answer itself (drip, stream…). */
export async function startRawSelfSignedServer(handle) {
  const server = https.createServer(throwawayCertificate(), handle);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    host: `127.0.0.1:${server.address().port}`,
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

export async function startSelfSignedServer(answer) {
  return startRawSelfSignedServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      response.writeHead(answer(request, Buffer.concat(chunks))).end();
    });
  });
}
