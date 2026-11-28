// Testhelfer (Karte 2): Einige Tests legen Spieler auf das k-te freie Küstenfeld ab Zeile 10 und verlassen sich auf die
// Lage (Nachbarn, kurze Fahrzeiten, Seewege zu Nestern). Mit den genaueren Küstenlinien verschiebt sich diese Abzählung
// quer über die Karte. Darum wird wie bis 0.50 abgezählt (altes Gelände, alte Nest- und Handelshafenfelder) und jedes
// Feld, das heute nicht mehr passt, auf das nächste heute gültige freie Küstenfeld nachgeführt – eindeutig (kein Feld
// doppelt) und unabhängig von der Reihenfolge der Aufrufe.
import {
  COLS, ROWS, TRADE_PORTS, hexAtLonLat, hexIndex, isCoast, isTradePortHex, legacyNestSites, legacyTerrainMap, nearestHex, nestSites,
  type Hex,
} from "@tidefront/world";

const lists = new Map<boolean, Hex[]>();

function mapped(noTradePort: boolean): Hex[] {
  const hit = lists.get(noTradePort);
  if (hit) return hit;
  const t = legacyTerrainMap();
  const oldNests = new Set(legacyNestSites().map((n) => `${n.col},${n.row}`));
  const oldPorts = new Set(TRADE_PORTS.map(([lon, lat]) => { const h = hexAtLonLat(lon, lat); return `${h.col},${h.row}`; }));
  const nests = new Set(nestSites().map((n) => `${n.col},${n.row}`));
  const ok = (c: number, r: number) => isCoast(c, r) && !isTradePortHex(c, r) && !nests.has(`${c},${r}`);
  const legacy: Hex[] = [];
  for (let row = 10; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const key = `${col},${row}`;
    if (t[hexIndex(col, row)] === "coast" && !oldNests.has(key) && !(noTradePort && oldPorts.has(key))) legacy.push({ col, row });
  }
  const used = new Set(legacy.filter((h) => ok(h.col, h.row)).map((h) => `${h.col},${h.row}`));
  const out = legacy.map((h) => {
    if (ok(h.col, h.row)) return h;
    const n = nearestHex(h, (c, r) => ok(c, r) && !used.has(`${c},${r}`)) ?? h;
    used.add(`${n.col},${n.row}`);
    return n;
  });
  lists.set(noTradePort, out);
  return out;
}

export function legacyFreeCoast(skip: number, opts: { noTradePort?: boolean } = {}): Hex {
  const h = mapped(!!opts.noTradePort)[skip];
  if (!h) throw new Error("no coast");
  return h;
}
