// Karte 2: Küstenlinien als Vektorgeometrie in Weltkoordinaten (km). Die Ringe aus @tidefront/world werden für die
// Darstellung leicht geglättet (Chaikin), damit die Küste bei jedem Zoom rund statt eckig wirkt. Liefert Landflächen
// (Maske), Küstenzüge (ohne Kanäle) und kleine Inseln; dazu den nächsten Küstenpunkt zu einem Ort (Hafenzeichen an
// die Küste statt in die Feldmitte).
import { ISLANDS, ISLETS, KM_PER_DEG_LAT, KM_PER_DEG_LON, LAND, LAT1, LON0, WATER, WATER_DRAW } from "@tidefront/world";

type Ring = readonly (readonly [number, number])[];
export interface XY { x: number; y: number }

export const xyOf = (lon: number, lat: number): XY => ({ x: (lon - LON0) * KM_PER_DEG_LON, y: (LAT1 - lat) * KM_PER_DEG_LAT });

/** Geschlossenen Ring glätten (Chaikin, je Durchgang zwei Punkte je Kante). */
function chaikin(pts: XY[], passes: number): XY[] {
  let p = pts;
  for (let k = 0; k < passes; k++) {
    const out: XY[] = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    p = out;
  }
  return p;
}

const toXY = (r: Ring) => r.map(([lon, lat]) => xyOf(lon, lat));

function inPoly(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export interface Islet extends XY { r: number }

export interface CoastGeometry {
  /** Landflächen (geglättet, geschlossen). */
  land: XY[][];
  /** Wasserflächen in Landflächen (Rotes Meer) und Kanäle (nur Bild). */
  holes: XY[][];
  /** Zu zeichnende Küstenzüge (Kanäle ausgespart). */
  shores: XY[][];
  /** Kleine Inseln ohne eigenen Ring: Mittelpunkt und Radius (km). */
  islets: Islet[];
}

let cache: CoastGeometry | null = null;

export function coastGeometry(): CoastGeometry {
  if (cache) return cache;
  const land = LAND.map((r) => chaikin(toXY(r), 1));
  const water = WATER.map((r) => chaikin(toXY(r), 1));
  const draw = WATER_DRAW.map((r) => toXY(r));
  const shores: XY[][] = [];
  for (const ring of [...land, ...water]) cutPassages(ring, (run) => shores.push(run));
  const islets: Islet[] = [];
  const seen = new Set<string>();
  for (const [lon, lat] of [...ISLANDS.map(([a, b]) => [a, b] as const), ...ISLETS]) {
    const k = `${lon.toFixed(1)},${lat.toFixed(1)}`;
    if (seen.has(k) || LAND.some((r) => inPoly(lon, lat, r))) continue;
    seen.add(k);
    islets.push({ ...xyOf(lon, lat), r: 4 + ((Math.abs(lon * 7 + lat * 13) % 1) * 3) });
  }
  cache = { land, holes: [...water, ...draw], shores, islets };
  return cache;
}

/** Küstenzug in Stücke außerhalb der Kanäle (WATER_DRAW) zerlegen – dort keine Linie quer übers Wasser. */
function cutPassages(ring: XY[], emit: (run: XY[]) => void): void {
  const boxes = WATER_DRAW.map((r) => r.map(([lon, lat]) => xyOf(lon, lat)));
  const inside = (p: XY) => boxes.some((b) => {
    let ins = false;
    for (let i = 0, j = b.length - 1; i < b.length; j = i++) {
      if ((b[i].y > p.y) !== (b[j].y > p.y) && p.x < ((b[j].x - b[i].x) * (p.y - b[i].y)) / (b[j].y - b[i].y) + b[i].x) ins = !ins;
    }
    return ins;
  });
  let run: XY[] = [];
  const flush = () => { if (run.length > 1) emit(run); run = []; };
  for (let i = 0; i <= ring.length; i++) {
    const p = ring[i % ring.length];
    if (inside(p)) { flush(); continue; }
    run.push(p);
  }
  flush();
}

// ---------------------------------------------------------------- nächster Küstenpunkt (Gitter-Index der Kanten)

const CELL = 80;
let index: Map<string, [XY, XY][]> | null = null;

function edgeIndex(): Map<string, [XY, XY][]> {
  if (index) return index;
  index = new Map();
  for (const run of coastGeometry().shores) {
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i];
      const k = `${Math.floor((a.x + b.x) / 2 / CELL)},${Math.floor((a.y + b.y) / 2 / CELL)}`;
      const l = index.get(k) ?? [];
      l.push([a, b]);
      index.set(k, l);
    }
  }
  return index;
}

/** Nächster Punkt der gezeichneten Küste zu p (höchstens maxKm entfernt), sonst null. */
export function nearestShore(p: XY, maxKm: number): XY | null {
  const idx = edgeIndex();
  let best: { q: XY; d: number } | null = null;
  const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL), n = Math.ceil(maxKm / CELL) + 1;
  for (let dx = -n; dx <= n; dx++) for (let dy = -n; dy <= n; dy++) {
    for (const [a, b] of idx.get(`${cx + dx},${cy + dy}`) ?? []) {
      const vx = b.x - a.x, vy = b.y - a.y;
      const l2 = vx * vx + vy * vy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0;
      const q = { x: a.x + t * vx, y: a.y + t * vy };
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d <= maxKm && (!best || d < best.d)) best = { q, d };
    }
  }
  return best?.q ?? null;
}
