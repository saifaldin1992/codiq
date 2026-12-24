/**
 * ق-492 — a day and a file are chosen in Arabic whatever language the browser is in: only
 * `<DateField>` holds a day, a month or an hour, and only `<FileField>` shows a file field. A file
 * field that is not seen (`sr-only`, `hidden`) stands behind a button or a label of its own.
 */
import ts from "typescript";

const DAYS = new Set(["date", "datetime-local", "month", "week", "time"]);

/** The name, line and first words of each field of `source` that shows the browser's language. */
export function foreignFields(source) {
  const found = [];
  const visit = (node) => {
    if (ts.isJsxOpeningLikeElement(node)) {
      const tag = node.tagName.getText();
      const given = (name) =>
        node.attributes.properties.find((one) => ts.isJsxAttribute(one) && one.name.text === name)
          ?.initializer;
      const kinds = (given("type")?.getText() ?? "").match(/["'][a-z-]+["']/g) ?? [];
      const types = kinds.map((kind) => kind.slice(1, -1));
      const unseen = /\b(sr-only|hidden)\b/.test(given("className")?.getText() ?? "");
      const day = tag !== "DateField" && types.some((type) => DAYS.has(type));
      const file = types.includes("file") && !unseen;
      if (day || file)
        found.push({
          line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
          text: `<${tag} type="${types.join("|")}"> — ${day ? "<DateField>" : "<FileField>"}`,
        });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
