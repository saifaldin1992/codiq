/** ق-515 — the code step at the market's checkout: his account's own number, once for all of it. */
import {
  PhoneCodeStep,
  type CodeDoor,
  type Sent,
  type StepProps,
} from "@/components/phone-code/PhoneCodeStep";
import { accountCall } from "../market-shopper";

const posted = (body: object) => ({ method: "POST", body: JSON.stringify(body) });
const door: CodeDoor = {
  send: (_phone, channel) => accountCall<Sent>("/api/market/me/phone-code", posted({ channel })),
  verify: (_phone, code) => accountCall("/api/market/me/phone-code/verify", posted({ code })),
};

export const MarketPhoneCode = (step: StepProps) => (
  <PhoneCodeStep door={door} doneWords="phoneCode.doneMarket" {...step} />
);
