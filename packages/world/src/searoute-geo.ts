// Seewege, Karte 2 (nach 0.50): Prüfung gegen die echte Küstenlinie. Mit den genaueren Küsten ist z. B. Italien in
// weiten Teilen nur noch ein Feld breit (lauter Küstenfelder). Ein Schritt zwischen zwei Küstenfeldern gilt deshalb nur,
// wenn die Verbindung der Feldmitten nahe am Wasser bleibt (höchstens INLAND_KM von einer Küstenlinie entfernt oder
// sie kreuzend) – sonst wäre es eine Fahrt quer über Land.
import { LAND, WATER } from "./coast.ts";
import { KM_PER_DEG_LAT, KM_PER_DEG_LON, LAT1, LON0 } from "./index.ts";

/** Höchster Abstand (Projektions-km) der Verbindung zweier Küstenfeld-Mitten zur nächsten Küstenlinie. */
export const INLAND_KM = 30;

type Seg = [number, number, number, number];
let segs: Seg[] | null = null;

function coastSegments(): Seg[] {
  if (segs) return segs;
  const out: Seg[] = [];
  for (const r of [...LAND, ...WATER]) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      out.push([(r[j][0] - LON0) * KM_PER_DEG_LON, (LAT1 - r[j][1]) * KM_PER_DEG_LAT, (r[i][0] - LON0) * KM_PER_DEG_LON, (LAT1 - r[i][1]) * KM_PER_DEG_LAT]);
    }
  }
  segs = out;
  return out;
}

function pointSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(ax + t * dx - px, ay + t * dy - py);
}

function crosses(a: Seg, b: Seg): boolean {
  const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return o(a[0], a[1], a[2], a[3], b[0], b[1]) * o(a[0], a[1], a[2], a[3], b[2], b[3]) < 0 &&
    o(b[0], b[1], b[2], b[3], a[0], a[1]) * o(b[0], b[1], b[2], b[3], a[2], a[3]) < 0;
}

/** Bleibt die Strecke (Projektions-km) höchstens INLAND_KM von einer Küstenlinie entfernt (oder kreuzt sie eine)? */
export function nearWater(ax: number, ay: number, bx: number, by: number): boolean {
  const s: Seg = [ax, ay, bx, by];
  const lim = INLAND_KM;
  for (const c of coastSegments()) {
    if (Math.min(c[0], c[2]) > Math.max(ax, bx) + lim || Math.max(c[0], c[2]) < Math.min(ax, bx) - lim) continue;
    if (Math.min(c[1], c[3]) > Math.max(ay, by) + lim || Math.max(c[1], c[3]) < Math.min(ay, by) - lim) continue;
    if (crosses(s, c)) return true;
    const d = Math.min(pointSeg(ax, ay, c[0], c[1], c[2], c[3]), pointSeg(bx, by, c[0], c[1], c[2], c[3]),
      pointSeg(c[0], c[1], ax, ay, bx, by), pointSeg(c[2], c[3], ax, ay, bx, by));
    if (d <= lim) return true;
  }
  return false;
}

function inRing(lon: number, lat: number, ring: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Liegt der Punkt (Projektions-km) auf Land und weiter als INLAND_KM von jeder Küstenlinie (Glättung der Route)? */
export function deepInland(x: number, y: number): boolean {
  const lon = LON0 + x / KM_PER_DEG_LON;
  const lat = LAT1 - y / KM_PER_DEG_LAT;
  if (!LAND.some((r) => inRing(lon, lat, r)) || WATER.some((r) => inRing(lon, lat, r))) return false;
  return !nearWater(x, y, x, y);
}
