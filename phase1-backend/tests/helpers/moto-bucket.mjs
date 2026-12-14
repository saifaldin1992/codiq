/**
 * A real S3-compatible bucket for a suite (moto on `port`), with the PRODUCT_S3_* variables set
 * BEFORE the app is imported — the storage client reads them once. Returns the S3 client, the
 * bucket's name, and `stop` for the suite's `finally`.
 */
import { spawn } from "node:child_process";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { killTree } from "./child-process.mjs";

/** Polls `url` until anything answers — moto takes a moment to bind its port. */
async function serverAnswers(url, tries = 60) {
  const pause = () => new Promise((resolve) => setTimeout(resolve, 200));
  for (let left = tries; left > 0; left -= 1) {
    const answered = await fetch(url).then(
      () => true,
      () => false
    );
    if (answered) return;
    await pause();
  }
  throw new Error("Moto S3-compatible test server did not start.");
}

export async function startMotoBucket(port, bucket) {
  Object.assign(process.env, {
    PRODUCT_S3_ENDPOINT: `http://127.0.0.1:${port}`,
    PRODUCT_S3_BUCKET: bucket,
    PRODUCT_S3_ACCESS_KEY_ID: "S3RVER",
    PRODUCT_S3_SECRET_ACCESS_KEY: "S3RVER",
    PRODUCT_S3_REGION: "us-east-1",
    PRODUCT_S3_FORCE_PATH_STYLE: "true",
  });
  const moto = spawn("moto_server", ["-H", "127.0.0.1", "-p", String(port)], { stdio: "ignore" });
  await serverAnswers(`http://127.0.0.1:${port}`);
  const s3 = new S3Client({
    endpoint: process.env.PRODUCT_S3_ENDPOINT,
    region: "us-east-1",
    forcePathStyle: true,
    credentials: { accessKeyId: "S3RVER", secretAccessKey: "S3RVER" },
  });
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  return { s3, bucket, stop: () => killTree(moto) };
}

/** A 2×2 PNG, the smallest picture the image checks accept. */
export const TINY_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d494844520000000200000002080600000072b60d240000000970485973000003e8000003e801b57b526b000000114944415408d763e0d10bfb0fc20c300600322c063d26facb460000000049454e44ae426082",
  "hex"
);
