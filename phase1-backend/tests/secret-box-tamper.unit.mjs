/**
 * Review batch 15 — a sealed secret that has been tampered with is refused, never read.
 *
 * `openSecret` hands a plaintext value through (a row not yet sealed), and must REFUSE an
 * envelope that does not open: a tampered row mistaken for «still plaintext» would be handed
 * to the TOTP verifier as a secret. The refusals — the wrong number of parts, a key id no
 * deployment declared, an iv or tag of the wrong length, a ciphertext whose tag does not match
 * — had no test of their own.
 */
import assert from "node:assert/strict";

process.env.CODIQ_ENCRYPTION_KEY ??= "tamper-test-encryption-root-not-a-secret-0123456789";
const { sealSecret, openSecret, isSealed } = await import("../src/auth/secret-box.ts");

const PURPOSE = "password-reset-link";
const sealed = sealSecret(PURPOSE, "https://codiq.test/reset?t=abc");
assert.ok(isSealed(sealed));
assert.equal(openSecret(PURPOSE, sealed), "https://codiq.test/reset?t=abc", "the round trip");
assert.equal(openSecret(PURPOSE, "plain value"), "plain value", "not sealed: passed through");

const parts = sealed.split(".");
const swap = (index, value) => parts.map((part, i) => (i === index ? value : part)).join(".");
assert.throws(() => openSecret(PURPOSE, parts.slice(0, 4).join(".")), /expected 5 parts/);
assert.throws(() => openSecret(PURPOSE, swap(1, "k-unknown")), /no key with id k-unknown/);
assert.throws(() => openSecret(PURPOSE, swap(2, "AA")), /-byte iv/);
assert.throws(() => openSecret(PURPOSE, swap(3, "AA")), /-byte tag/);
const flipped = Buffer.from(parts[4], "base64url");
flipped[0] ^= 0xff;
assert.throws(() => openSecret(PURPOSE, swap(4, flipped.toString("base64url"))), "a changed byte");
assert.throws(() => openSecret("platform-owner-totp", sealed), "sealed for one purpose, opened as another");

console.log(JSON.stringify({ suite: "secret-box-tamper", status: "passed" }));
