/**
 * ق-347 — ONE S3 CLIENT PER CONFIGURATION, AND IT GIVES UP.
 *
 * Before this, every storage call built a fresh `S3Client` (a new connection
 * pool each time) and none of them had a deadline: a storage endpoint that
 * accepted the connection and then went quiet held the request — and the
 * worker slot behind it — for as long as the socket stayed open.
 *
 * Now the client is cached by its configuration and carries two deadlines:
 * five seconds to connect, thirty to answer (an image or a backup part is
 * never slower than that on a healthy bucket). `CODIQ_S3_REQUEST_TIMEOUT_MS`
 * shortens the second for tests; it is read when a client is first built.
 */
import { S3Client } from "@aws-sdk/client-s3";

type S3ClientConfig = {
  endpoint: string;
  region: string;
  forcePathStyle: boolean;
  accessKeyId: string;
  secretAccessKey: string;
  /** ق-556: no checksum the protocol does not ask for — a store that is not S3 may refuse it. */
  plainUploads?: boolean;
};

const CONNECT_TIMEOUT_MS = 5_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const cache = new Map<string, S3Client>();

function requestTimeout() {
  const configured = Number(process.env.CODIQ_S3_REQUEST_TIMEOUT_MS);
  return Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_REQUEST_TIMEOUT_MS;
}

export function sharedS3Client(config: S3ClientConfig): S3Client {
  const key = JSON.stringify([
    config.endpoint,
    config.region,
    config.forcePathStyle,
    config.accessKeyId,
    config.secretAccessKey,
    config.plainUploads,
  ]);
  let client = cache.get(key);
  if (!client) {
    const timeout = requestTimeout();
    client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      ...(config.plainUploads && {
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
      }),
      requestHandler: {
        connectionTimeout: Math.min(CONNECT_TIMEOUT_MS, timeout),
        requestTimeout: timeout,
        // Without this the SDK only LOGS a warning when the deadline passes and
        // keeps waiting — the test caught exactly that.
        throwOnRequestTimeout: true,
      },
    });
    cache.set(key, client);
  }
  return client;
}
