/*
 * Prints the local SQLite tables for assignment evidence.
 * Written with Claude assistance; reviewed by me.
 */

const db = require("../src/db/database");

const tables = db
  .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
  .all();

for (const { name } of tables) {
  console.log(`\n[${name}]`);
  const columns = db.prepare(`PRAGMA table_info(${name})`).all();
  console.log(columns.map((column) => column.name).join(" | "));
  const rows = db.prepare(`SELECT * FROM ${name}`).all();
  if (rows.length === 0) {
    console.log("(no rows)");
    continue;
  }
  for (const row of rows) {
    console.log(columns.map((column) => row[column.name]).join(" | "));
  }
}
