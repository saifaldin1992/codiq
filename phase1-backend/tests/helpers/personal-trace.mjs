/**
 * Where a person's words are in the database: every column of text, JSON or a list of texts in
 * every table, read whole. A new table is searched the day it is made; nothing is listed by hand.
 */
const QUOTED = /^[a-z0-9_]+$/;

async function wordColumns(prisma, storeId) {
  const columns = await prisma.$queryRaw`
    SELECT c.table_name AS "table", c.column_name AS "column"
      FROM information_schema.columns c
      JOIN information_schema.tables t USING (table_schema, table_name)
     WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
       AND (c.data_type IN ('text', 'character varying', 'character', 'json', 'jsonb')
            OR (c.data_type = 'ARRAY' AND c.udt_name IN ('_text', '_varchar')))
     ORDER BY 1, 2`;
  if (!storeId) return columns;
  const scoped = await prisma.$queryRaw`
    SELECT table_name AS "table" FROM information_schema.columns
     WHERE table_schema = 'public' AND column_name = 'store_id'`;
  const tables = new Set(scoped.map((row) => row.table));
  return columns.filter((row) => tables.has(row.table));
}

/**
 * The «table.column» places that hold any of `words`, in the whole database or in one store's
 * tables. A number is found however it was written: Arabic digits, spaces and dashes included.
 */
export async function tracesOf(prisma, words, { storeId } = {}) {
  const found = [];
  for (const { table, column } of await wordColumns(prisma, storeId)) {
    if (!QUOTED.test(table) || !QUOTED.test(column)) throw new Error(`${table}.${column}`);
    const plain = `regexp_replace(translate(lower("${column}"::text),
      '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[[:space:]-]', '', 'g')`;
    const inStore = storeId ? "AND store_id = $2::uuid" : "";
    const [{ hits }] = await prisma.$queryRawUnsafe(
      `SELECT count(*)::int AS hits FROM "${table}" WHERE ${plain} LIKE ANY ($1::text[]) ${inStore}`,
      words.map((word) => `%${word.toLowerCase()}%`),
      ...(storeId ? [storeId] : [])
    );
    if (hits) found.push(`${table}.${column}`);
  }
  return found;
}
