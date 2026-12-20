/**
 * ق-364 — the strength meter and the server agree on every password.
 *
 * Both read one rule now (shared/auth/password-rules.ts), so they cannot disagree on the list or
 * the checks. They can still disagree on what is NOT shared: the server alone adds the breach
 * list, and the meter scores length and variety on top. So the two are RUN against the same
 * corpus and must give the same verdict on each — the failure a person would meet as «the bar
 * said قوية and the server said no». Kept from the mirror guard it replaces.
 *
 * Run: pnpm password:unit
 */
import assert from "node:assert/strict";

const { assertPasswordAcceptable } = await import("../src/auth/password-policy.ts");
const { assessPassword } = await import("../../client/src/lib/password-strength.ts");

const CORPUS = [
  // refused
  "password",
  "PASSWORD",
  "P@ssw0rd",
  "12345678",
  "1234567890",
  "123456789012",
  "Adm1n123",
  "admin2026",
  "alnoor123",
  "codiq123",
  "baghdad123",
  "aaaaaaaaaaaa",
  "abcdefgh",
  "87654321",
  "abcabcabcabc",
  "qwerty123",
  "bismillah",
  "short",
  "s9Kd2mQ",
  // accepted
  "shrt1abc",
  "burtuqal-jamil",
  "burtuqal-jamil-2026",
  "MatjarAlNoor!47",
  "correcthorsebattery",
  "T4jir-Baghdad-88",
  "zaytoun.wa.laymoon",
  "29471638",
  "khamsatun",
  "acegikmoq",
  "K7M2PQR4TV9XZBN",
  "شجرة الرمان في بيت جدي",
];

const disagreements = [];
for (const candidate of CORPUS) {
  let serverAccepts = true;
  try {
    assertPasswordAcceptable(candidate);
  } catch {
    serverAccepts = false;
  }
  const meterAccepts = assessPassword(candidate).accepted;
  if (serverAccepts !== meterAccepts) {
    disagreements.push(
      `«${candidate}» — server ${serverAccepts ? "accepts" : "refuses"}, meter ${meterAccepts ? "accepts" : "refuses"}`
    );
  }
}
assert.deepEqual(
  disagreements,
  [],
  `the meter and the server disagree:${disagreements.join("; ")}`
);

// …and the corpus must actually contain both outcomes, or the loop above proves
// nothing: two implementations that refuse everything also never disagree.
const accepted = CORPUS.filter((candidate) => assessPassword(candidate).accepted).length;
assert.ok(
  accepted >= 10,
  `the corpus has only ${accepted} accepted entries — it is not exercising the accept path`
);
assert.ok(CORPUS.length - accepted >= 10, "the corpus is not exercising the refuse path");

console.log(
  JSON.stringify({ suite: "password-agreement", status: "passed", corpus: CORPUS.length, accepted })
);
