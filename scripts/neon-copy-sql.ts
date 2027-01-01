// Writes the SQL that fills the Neon tables, and the counts to expect afterwards. It doesn't connect to
// Neon. Run with: npx tsx --conditions=react-server scripts/neon-copy-sql.ts <output folder> [leads.json]
// Without leads.json it uses the made-up customers from the tests. Never commit the output: with real
// customers it holds names, emails and phone numbers.
import { promises as fs } from "fs";
import path from "path";
import { resolveItemId } from "../src/lib/legacy-item-ids";
import { vendors } from "../src/data/vendors";
import { getLiveCatalogItems } from "../src/lib/catalog-live";
import { buildCopy, CHECK_SQL, expectedCheck, toSql } from "../src/lib/db-copy";
import type { Lead } from "../src/lib/store";
import { madeUpLeads } from "../tests/fixtures/made-up-leads";

async function main() {
  const [out, leadsFile] = process.argv.slice(2);
  if (!out) throw new Error("Give an output folder");
  const leads: Lead[] = leadsFile ? JSON.parse(await fs.readFile(leadsFile, "utf8")) : madeUpLeads;
  const source = { leads, items: await getLiveCatalogItems(), vendors, resolveItemId };
  const { rows, problems } = buildCopy(source);
  await fs.mkdir(out, { recursive: true });
  const write = (name: string, s: string) => fs.writeFile(path.join(out, name), s);
  await write("copy.sql", `begin;\n${toSql(rows).join("\n")}\ncommit;\n`);
  await write("check.sql", CHECK_SQL);
  await write("expected.json", JSON.stringify(expectedCheck(source), null, 2));
  await write("problems.json", JSON.stringify(problems, null, 2));
  for (const [table, r] of Object.entries(rows)) console.log(`${table}: ${r.length}`);
  console.log(`${problems.length} things to look at, see problems.json`);
}
void main();
