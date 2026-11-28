// Testhelfer (Karte 2): Einige Tests legen Spieler auf das k-te freie Küstenfeld ab Zeile 10 und verlassen sich auf die
// Lage (Nachbarn, kurze Fahrzeiten). Mit den genaueren Küstenlinien verschiebt sich diese Abzählung quer über die
// Karte. Darum wird wie bis 0.50 abgezählt (altes Gelände, alte Nest- und Handelshafenfelder) und das Ergebnis auf das
// nächste heute gültige freie Küstenfeld nachgeführt – die Lage bleibt praktisch gleich.
import {
  COLS, ROWS, TRADE_PORTS, hexAtLonLat, hexIndex, isCoast, isTradePortHex, legacyNestSites, legacyTerrainMap, nearestHex, nestSites,
  type Hex,
} from "@tidefront/world";

export function legacyFreeCoast(skip: number, opts: { noTradePort?: boolean } = {}): Hex {
  const t = legacyTerrainMap();
  const oldNests = new Set(legacyNestSites().map((n) => `${n.col},${n.row}`));
  const oldPorts = new Set(TRADE_PORTS.map(([lon, lat]) => { const h = hexAtLonLat(lon, lat); return `${h.col},${h.row}`; }));
  const nests = new Set(nestSites().map((n) => `${n.col},${n.row}`));
  let k = 0;
  for (let row = 10; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const key = `${col},${row}`;
    if (t[hexIndex(col, row)] !== "coast" || oldNests.has(key) || (opts.noTradePort && oldPorts.has(key)) || k++ !== skip) continue;
    const ok = (c: number, r: number) => isCoast(c, r) && !isTradePortHex(c, r) && !nests.has(`${c},${r}`);
    const h = ok(col, row) ? { col, row } : nearestHex({ col, row }, ok);
    if (!h) throw new Error("no coast");
    return h;
  }
  throw new Error("no coast");
}
