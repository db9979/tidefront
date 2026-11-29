// Freie Küstenfelder für Server-Tests aus dem tatsächlichen Datenbankstand (ENTSCHEIDUNGEN-9): Häfen von KI-Spielern,
// Start-Nester und Rohstofffelder entstehen zur Laufzeit und teils zufällig – ein fortgezählter Index über die
// statische Karte kollidiert damit gelegentlich (chooseBase → field_taken).
import { isCoast, isTradePortHex, COLS, ROWS } from "@tidefront/world";
import { tables, type Db } from "@tidefront/db";
import { chooseBase, type Engine } from "../src/index.ts";

/** Küstenfelder ab Zeile `fromRow` in fester Reihenfolge, die laut Datenbank frei sind (kein Hafen, Nest, Rohstofffeld). */
export async function freeCoastFields(db: Db, fromRow = 12): Promise<{ col: number; row: number }[]> {
  const [bases, nests, fields] = await Promise.all([
    db.select({ col: tables.base.col, row: tables.base.row }).from(tables.base),
    db.select({ col: tables.nest.col, row: tables.nest.row }).from(tables.nest),
    db.select({ col: tables.resourceField.col, row: tables.resourceField.row }).from(tables.resourceField),
  ]);
  const taken = new Set([...bases, ...nests, ...fields].map((x) => `${x.col},${x.row}`));
  const out: { col: number; row: number }[] = [];
  for (let row = fromRow; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (isCoast(col, row) && !isTradePortHex(col, row) && !taken.has(`${col},${row}`)) out.push({ col, row });
  }
  return out;
}

/**
 * Heimathafen auf dem `skip`-ten freien Küstenfeld anlegen; ist es inzwischen belegt (field_taken), das nächste.
 * Liefert das Feld und die Hafen-ID.
 */
export async function chooseFreeBase(
  engine: Engine, playerId: number, key: () => string, name: string, skip: number, fromRow = 12,
): Promise<{ col: number; row: number; baseId: number }> {
  const free = await freeCoastFields(engine.db, fromRow);
  for (let i = skip; i < free.length; i++) {
    const f = free[i];
    const r = await chooseBase(engine, playerId, key(), { ...f, name, nightShieldStartHour: null, tzOffsetMinutes: 0 });
    if (r.ok) return { ...f, baseId: (r as { baseId: number }).baseId };
    if ((r as { code?: string }).code !== "field_taken") throw new Error(`chooseBase: ${JSON.stringify(r)}`);
  }
  throw new Error("kein freies Küstenfeld");
}
