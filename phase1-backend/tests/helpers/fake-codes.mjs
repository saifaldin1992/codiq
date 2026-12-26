/**
 * ق-515 — the codes the test sender «sent» from a server that runs as its own process: it writes
 * each on its output (services/phone-codes/provider.ts). Start the server with `PHONE_CODES`.
 */
export const PHONE_CODES = {
  env: { CODIQ_PHONE_CODES_PROVIDER: "fake" },
  stdio: ["ignore", "pipe", "inherit"],
};

export function codesFrom(web) {
  const sent = [];
  let rest = "";
  web.stdout.setEncoding("utf8").on("data", (chunk) => {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop();
    for (const line of lines)
      if (line.startsWith('{"fakePhoneCode"')) sent.push(JSON.parse(line).fakePhoneCode);
  });
  /** The newest message to `phone` (E.164), once there are `atLeast` of them. */
  return async function codeTo(phone, atLeast = 1) {
    for (let tries = 0; tries < 100; tries += 1) {
      const his = sent.filter((message) => message.to === phone);
      if (his.length >= atLeast) return his.at(-1);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`no code reached ${phone}`);
  };
}
