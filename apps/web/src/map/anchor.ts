// Karte 2: Zeichenposition eines Felds („Anker“) und Linien/bewegte Symbole, die dort anschließen. Seit Karte 2 stehen
// Hafen- und Nestzeichen auf Küstenfeldern am Ufer (markerXY) und Handelshäfen an ihrer echten Lage – Routen und
// Verbände rechnen aber (wie der Server) mit den Feldmitten. Diese Hilfen setzen nur die Darstellung um: Anfangs- und
// Endpunkt einer Linie, die auf einer Feldmitte beginnt oder endet, rücken auf das Zeichen; ein Symbol auf dem ersten
// bzw. letzten Abschnitt wandert mit (gleicher Anteil des Abschnitts). Entfernungen und Fahrzeiten bleiben unverändert.
// Ohne Pixi (Unit-Tests: packages/game-core/test/karte-anker.test.ts).
import { HEX_SIZE_KM, hexAtXY, hexCenterXY, inGrid, terrainAt, tradePortHexes } from "@tidefront/world";
import { nearestShore, xyOf, type XY } from "./coastline.ts";

type Hex = { col: number; row: number };

/**
 * Lage eines Zeichens auf einem Feld: Küstenfelder (Häfen, Nester) auf dem nächsten Punkt der gezeichneten Küste
 * innerhalb des Felds, sonst die Feldmitte. So steht ein Hafen am Ufer statt bis zu 50 km im Binnenland.
 */
export function markerXY(col: number, row: number): XY {
  const c = hexCenterXY(col, row);
  if (terrainAt(col, row) !== "coast") return c;
  const s = nearestShore(c, HEX_SIZE_KM * 0.8);
  if (!s) return c;
  // ein Stück landeinwärts (2 km), damit das Zeichen nicht halb im Wasser steht
  const d = Math.hypot(c.x - s.x, c.y - s.y) || 1;
  const k = Math.min(1, 2 / d);
  return { x: s.x + (c.x - s.x) * k, y: s.y + (c.y - s.y) * k };
}

const anchors = new Map<string, XY>();

/**
 * Zeichenposition eines Felds: Handelshafen an seiner echten Lage (wie das Ankerzeichen in HexMap), sonst markerXY.
 * Zwischengespeichert (Küstensuche).
 */
export function anchorXY(col: number, row: number): XY {
  const key = `${col},${row}`;
  let p = anchors.get(key);
  if (p) return p;
  // Feld eines Handelshafens: Ankerzeichen an der echten Lage (tradePortHexes: Feld = nächstes Küstenfeld dazu).
  const port = tradePortHexes().find((t) => t.col === col && t.row === row);
  p = port ? xyOf(port.lon, port.lat) : markerXY(col, row);
  anchors.set(key, p);
  return p;
}

/** Zeichenposition, wenn p (Projektions-km) auf einer Feldmitte liegt, sonst null (Wendepunkt, freie Position). */
function anchorAt(p: XY): XY | null {
  const h = hexAtXY(p.x, p.y);
  if (!inGrid(h.col, h.row)) return null;
  const c = hexCenterXY(h.col, h.row);
  return Math.hypot(c.x - p.x, c.y - p.y) <= 0.5 ? anchorXY(h.col, h.row) : null;
}

/**
 * Gezeichneter Linienzug: erster und letzter Punkt rücken von der Feldmitte auf die Zeichenposition (Hafen am Ufer,
 * Handelshafen, Nest). Punkte, die nicht auf einer Feldmitte liegen (Wendepunkt der Aufklärung), bleiben; ebenso alle
 * Zwischenpunkte – die Fahrt führt so vom Zeichen am Ufer direkt zum ersten Wegpunkt auf See.
 */
export function routePointsOnMap(pts: readonly XY[]): XY[] {
  const out = pts.map((p) => ({ x: p.x, y: p.y }));
  if (out.length === 0) return out;
  const a = anchorAt(out[0]);
  if (a) out[0] = { ...a };
  if (out.length > 1) {
    const b = anchorAt(out[out.length - 1]);
    if (b) out[out.length - 1] = { ...b };
  }
  return out;
}

/** Linienzug über die Mitten der Felder einer Route (Seewege), Enden auf den Zeichen. */
export function routeHexesOnMap(hexes: readonly (readonly [number, number])[]): XY[] {
  return routePointsOnMap(hexes.map(([c, r]) => hexCenterXY(c, r)));
}

/** Gerade Linie zwischen zwei Feldern (ohne Route), Enden auf den Zeichen. */
export function lineOnMap(from: Hex, to: Hex): XY[] {
  return [anchorXY(from.col, from.row), anchorXY(to.col, to.row)];
}

/** Anteil t (0–1) von p auf dem Abschnitt a→b, wenn p (bis auf Rundung) darauf liegt, sonst null. */
function along(p: XY, a: XY, b: XY): number | null {
  const vx = b.x - a.x, vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;
  if (l2 <= 1e-9) return Math.hypot(p.x - a.x, p.y - a.y) <= 0.5 ? 0 : null;
  const t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2;
  if (t < -1e-6 || t > 1 + 1e-6) return null;
  const qx = a.x + vx * t, qy = a.y + vy * t;
  return Math.hypot(p.x - qx, p.y - qy) <= 0.5 ? Math.max(0, Math.min(1, t)) : null;
}

/**
 * Position eines bewegten Symbols auf der gezeichneten Linie: `p` rechnet (wie der Server) auf dem Linienzug über die
 * Feldmitten (`centers`); liegt p auf dem ersten oder letzten Abschnitt, steht das Symbol auf demselben Anteil des
 * gezeichneten Abschnitts (`drawn` = routePointsOnMap(centers)). Sonst unverändert (dort sind beide Linien gleich).
 */
export function pointOnMap(p: XY, centers: readonly XY[], drawn: readonly XY[]): XY {
  const n = centers.length;
  if (n < 2 || drawn.length !== n) return n === 1 && drawn.length === 1 && Math.hypot(p.x - centers[0].x, p.y - centers[0].y) <= 0.5 ? { ...drawn[0] } : p;
  const lerp = (a: XY, b: XY, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const t0 = along(p, centers[0], centers[1]);
  if (t0 !== null) return lerp(drawn[0], drawn[1], t0);
  const t1 = along(p, centers[n - 2], centers[n - 1]);
  if (t1 !== null) return lerp(drawn[n - 2], drawn[n - 1], t1);
  return p;
}
