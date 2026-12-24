import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { hasWords, t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { NumberedSteps } from "./numbered-steps";

/** `guide.orders.1`, `.2`, …: as many as were written for the screen. */
function numbered(keyOf: (n: number) => string): MessageKey[] {
  const keys: MessageKey[] = [];
  for (let n = 1, key = keyOf(1); hasWords(key); key = keyOf(++n)) keys.push(key);
  return keys;
}

/** What the screen is for, in steps, and what is asked about it. */
export function HelpText({ id }: { id: string }) {
  const steps = numbered((n) => `guide.${id}.${n}`);
  const questions = numbered((n) => `guide.${id}.q${n}`);
  return (
    <>
      <NumberedSteps steps={steps.map((key) => t(key))} testId="help-steps" />
      <h3 className="mt-5 border-t border-codiq-border pt-4 text-base font-bold text-codiq-text">
        {t("guide.questions")}
      </h3>
      <Accordion type="single" collapsible data-testid="help-questions">
        {questions.map((key, at) => (
          <AccordionItem key={key} value={key} className="border-0">
            <AccordionTrigger className="py-3 text-start text-codiq-text">
              {t(key)}
            </AccordionTrigger>
            <AccordionContent className="leading-7 text-codiq-text-secondary">
              {t(`guide.${id}.a${at + 1}` as MessageKey)}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </>
  );
}
