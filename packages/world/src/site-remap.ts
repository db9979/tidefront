// Karte 2 (nach 0.50): Die Küstenlinien sind genauer, das Gelände einzelner Felder hat sich dadurch geändert. Die festen
// Plätze (Nester, Rohstofffelder) werden weiter aus dem eingefrorenen alten Gelände gewürfelt (legacy-terrain.ts) –
// so bleiben Reihenfolge, Stufen und Indizes gleich – und danach auf das aktuelle Gelände nachgeführt: Ein Platz, der
// nicht mehr passt (Nest nicht mehr auf Küste, Feld nicht mehr auf See nahe der Küste), rückt auf das nächste passende
// freie Feld. Handelshäfen liegen auf dem nächsten Küstenfeld zu ihrer echten Lage (tradePortHexes).
// Bestehende Welten bringt packages/engine/scripts/relocate-bases.ts auf diesen Stand.
import { TRADE_PORTS } from "./coast.ts";
import { LEGACY_TERRAIN_ROWS } from "./legacy-terrain.ts";
import { COLS, ROWS, hexAtLonLat, hexDistanceKm, hexIndex, neighbors, terrainMap, type Hex, type Terrain } from "./index.ts";

let legacy: Terrain[] | null = null;

/** Gelände bis 0.50 (eingefroren), Index hexIndex(col, row). */
export function legacyTerrainMap(): Terrain[] {
  if (legacy) return legacy;
  const out: Terrain[] = new Array(COLS * ROWS);
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const ch = LEGACY_TERRAIN_ROWS[row]?.[col] ?? ".";
    out[hexIndex(col, row)] = ch === "." ? "sea" : ch === "c" ? "coast" : "land";
  }
  legacy = out;
  return out;
}

/** Nächstes Feld (Großkreis-km, bei Gleichstand kleinerer Index), das `ok` erfüllt; null, wenn keins im Umkreis. */
export function nearestHex(from: Hex, ok: (col: number, row: number) => boolean, maxKm = 900): Hex | null {
  let best: { h: Hex; d: number } | null = null;
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (!ok(col, row)) continue;
    const d = hexDistanceKm(from, { col, row });
    if (d <= maxKm && (!best || d < best.d - 1e-9)) best = { h: { col, row }, d };
  }
  return best?.h ?? null;
}

export interface TradePortHex extends Hex {
  name: string;
  lon: number;
  lat: number;
}

let portCache: TradePortHex[] | null = null;

/** Felder der Handelshäfen: Feld der echten Lage, wenn es Küste ist, sonst das nächste Küstenfeld. */
export function tradePortHexes(): TradePortHex[] {
  if (portCache) return portCache;
  const t = terrainMap();
  portCache = TRADE_PORTS.map(([lon, lat, name]) => {
    const h = hexAtLonLat(lon, lat);
    const fit = t[hexIndex(h.col, h.row)] === "coast" ? h : nearestHex(h, (c, r) => t[hexIndex(c, r)] === "coast") ?? h;
    return { col: fit.col, row: fit.row, name, lon, lat };
  });
  return portCache;
}

/** Seefeld mit Küste als Nachbar oder übernächstem Feld (Lage eines Rohstofffelds). */
export function fieldSiteOk(t: readonly Terrain[], col: number, row: number): boolean {
  if (t[hexIndex(col, row)] !== "sea") return false;
  const near = neighbors(col, row);
  return [...near, ...near.flatMap((n) => neighbors(n.col, n.row))].some((n) => t[hexIndex(n.col, n.row)] === "coast");
}

/**
 * Plätze auf das aktuelle Gelände nachführen (Reihenfolge bleibt). `ok`: passt das Feld? Belegte Felder (`taken`, und
 * jeder schon vergebene Platz) werden übersprungen.
 */
export function remapSites<T extends Hex>(sites: readonly T[], ok: (col: number, row: number) => boolean, taken: Set<number> = new Set()): T[] {
  const used = new Set(taken);
  const out: T[] = [];
  // Zuerst alle passenden Plätze festhalten, damit ein verschobener Platz keinem unveränderten das Feld wegnimmt.
  const keep = sites.map((s) => ok(s.col, s.row) && !used.has(hexIndex(s.col, s.row)));
  sites.forEach((s, i) => { if (keep[i]) used.add(hexIndex(s.col, s.row)); });
  sites.forEach((s, i) => {
    if (keep[i]) { out.push(s); return; }
    const h = nearestHex(s, (c, r) => ok(c, r) && !used.has(hexIndex(c, r)));
    if (!h) return; // kein Ersatz in der Nähe: Platz entfällt
    used.add(hexIndex(h.col, h.row));
    out.push({ ...s, col: h.col, row: h.row });
  });
  return out;
}
