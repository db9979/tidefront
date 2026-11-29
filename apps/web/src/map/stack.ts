// Ruhige Karte: reine Rechnungen für Stapel und Konvoibündel (ohne Pixi; Unit-Tests: packages/game-core/test/karte-stapel.test.ts).
// Stapel: Zeichen, deren Abstand am Bildschirm unter einem Schwellwert liegt, bilden eine Gruppe; sichtbar bleibt das
// wichtigste (kleinste Priorität), die übrigen verschwinden hinter einem Chip mit Zahl. Gerechnet über ein Gitter mit
// Zellen in Schwellwertgröße (linear statt quadratisch), nur bei Zoom- oder Datenänderung bzw. gedrosselt für bewegte
// Verbände. Ab STACK_UNTIL (hohe Zoomstufe) stapeln nur noch Zeichen, die sich wirklich überdecken (z. B. ein Konvoi,
// der gerade aus dem Hafen ausläuft, oder ein Verband auf einem Nest) – die trennt kein Zoomen mehr.
// Bündel: Konvois mit gleichem Start, gleichem Ziel und gleicher Art (eigen/feindlich/fremd) fahren dieselbe Strecke in
// derselben Richtung – ein Zeichen an der vordersten Position mit „×n“ (analog zur Bündelung der Felderträge in
// packages/engine/src/lage.ts).

/** Ab dieser Zoomstufe nur noch echte Überdeckung (OVERLAP_PX) statt Nähe. */
export const STACK_UNTIL = 1.8;
/** Abstand in Bildschirmpixeln, unter dem sich zwei Zeichen sichtbar überdecken (Zeichen etwa 28 px groß). */
const OVERLAP_PX = 20;
/** Unterhalb: Übersicht mit kleinen Punkten (kleinerer Schwellwert). */
const OVERVIEW = 0.25;

export interface StackPoint {
  key: string;
  /** Weltkoordinaten (Projektions-km). */
  x: number;
  y: number;
  /** Kleiner = wichtiger; das wichtigste Zeichen einer Gruppe bleibt sichtbar (Anführer). */
  prio: number;
  /** Bleibt immer sichtbar und tritt keiner anderen Gruppe bei (eigener Hafen). */
  keep?: boolean;
}

export interface StackGroup {
  lead: string;
  /** Alle Schlüssel der Gruppe, Anführer zuerst, danach nach Priorität. */
  keys: string[];
}

/**
 * Schwellwert in Bildschirmpixeln: in der Übersicht (Punkte) klein, sonst etwa ein Zeichendurchmesser; Zeichen wachsen
 * beim Hineinzoomen leicht (wie lod.ts pinScale), der Schwellwert mit.
 */
export function stackThresholdPx(scale: number): number {
  if (scale < OVERVIEW) return 9;
  if (scale >= STACK_UNTIL) return OVERLAP_PX;
  const grow = Math.max(0.75, Math.min(1.3, scale / 0.3 + 0.35));
  return 24 * grow;
}

/**
 * Gruppen bilden: der Reihe nach (Priorität, dann Schlüssel – stabil) tritt jedes Zeichen der nächsten Gruppe bei,
 * deren Anführer näher als `px` Bildschirmpixel liegt, sonst gründet es eine neue. Zeichen mit `keep` gründen immer
 * eine eigene Gruppe. Ab STACK_UNTIL gilt der kleinere Überdeckungs-Schwellwert. Ergebnis in der Reihenfolge der Anführer.
 */
export function stackGroups(points: readonly StackPoint[], scale: number, px = stackThresholdPx(scale)): StackGroup[] {
  const sorted = [...points].sort((a, b) => a.prio - b.prio || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  if (px <= 0) return sorted.map((p) => ({ lead: p.key, keys: [p.key] }));
  const r = px / scale; // Weltmaß
  const cell = (v: number) => Math.floor(v / r);
  const grid = new Map<string, { p: StackPoint; g: StackGroup }[]>();
  const groups: StackGroup[] = [];
  for (const p of sorted) {
    let best: { g: StackGroup; d: number } | null = null;
    if (!p.keep) {
      const cx = cell(p.x), cy = cell(p.y);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        for (const l of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
          const d = Math.hypot(l.p.x - p.x, l.p.y - p.y);
          if (d < r && (!best || d < best.d)) best = { g: l.g, d };
        }
      }
    }
    if (best) { best.g.keys.push(p.key); continue; }
    const g = { lead: p.key, keys: [p.key] };
    groups.push(g);
    const k = `${cell(p.x)},${cell(p.y)}`;
    grid.set(k, [...(grid.get(k) ?? []), { p, g }]);
  }
  return groups;
}

type Hex = { col: number; row: number };
export interface BundleConvoy {
  id: number;
  from: Hex | null;
  to: Hex | null;
  own: boolean;
  enemy: boolean;
  departAtMs: number | null;
  arriveAtMs: number | null;
}

export interface ConvoyBundle {
  /** Vorderster Konvoi (größter Anteil der Fahrt zurückgelegt; bei Gleichstand frühere Ankunft, dann kleinere ID). */
  lead: number;
  /** Alle IDs, vorderster zuerst. */
  ids: number[];
}

/** Anteil der Fahrt (0–1) zum Zeitpunkt `now`; ohne Zeiten 0. */
function progress(c: BundleConvoy, now: number): number {
  if (c.departAtMs === null || c.arriveAtMs === null || c.arriveAtMs <= c.departAtMs) return 0;
  return Math.max(0, Math.min(1, (now - c.departAtMs) / (c.arriveAtMs - c.departAtMs)));
}

/**
 * Konvois bündeln: gleicher Start, gleiches Ziel (also gleiche Richtung) und gleiche Art. Konvois ohne Strecke (fremde
 * Sichtungen an einer gemeldeten Position) bleiben einzeln. Reihenfolge: nach der ersten ID je Bündel (stabil).
 */
export function convoyBundles(list: readonly BundleConvoy[], now: number): ConvoyBundle[] {
  const byKey = new Map<string, BundleConvoy[]>();
  const order: string[] = [];
  for (const c of list) {
    const k = c.from && c.to && c.departAtMs !== null
      ? `${c.from.col},${c.from.row}>${c.to.col},${c.to.row}:${c.own ? "o" : c.enemy ? "e" : "f"}`
      : `#${c.id}`;
    if (!byKey.has(k)) { byKey.set(k, []); order.push(k); }
    byKey.get(k)!.push(c);
  }
  return order.map((k) => {
    const ids = byKey.get(k)!
      .map((c) => ({ c, p: progress(c, now) }))
      .sort((a, b) => b.p - a.p || (a.c.arriveAtMs ?? 0) - (b.c.arriveAtMs ?? 0) || a.c.id - b.c.id)
      .map((x) => x.c.id);
    return { lead: ids[0], ids };
  });
}

/** Rechteck am Bildschirm (Pixel, relativ zum Anführer). */
export interface Rect { x0: number; y0: number; x1: number; y1: number }

/** Lagen des Stapel-Chips (Mitte, Pixel relativ zum Zeichen): rechts oben zuerst, dann links oben, unten, seitlich. */
export const CHIP_SIDES: readonly (readonly [number, number])[] = [[12, -11], [-12, -11], [12, 11], [-12, 11], [20, 0], [-20, 0]];

/**
 * Lage des Chips: die erste Seite, deren Rechteck (halbe Breite `hw`, halbe Höhe `hh`) kein Nachbarzeichen bzw.
 * Namensschild (`obstacles`) überdeckt; sonst die mit der kleinsten Überdeckung.
 */
export function chipSide(obstacles: readonly Rect[], hw: number, hh: number): readonly [number, number] {
  let best: { s: readonly [number, number]; a: number } | null = null;
  for (const s of CHIP_SIDES) {
    let a = 0;
    for (const o of obstacles) {
      const w = Math.min(s[0] + hw, o.x1) - Math.max(s[0] - hw, o.x0);
      const h = Math.min(s[1] + hh, o.y1) - Math.max(s[1] - hh, o.y0);
      if (w > 0 && h > 0) a += w * h;
    }
    if (a === 0) return s;
    if (!best || a < best.a) best = { s, a };
  }
  return best!.s;
}

/** Text des Chips: Bündel gleicher Konvois „×n“, gemischter Stapel nur die Zahl. */
export function stackChipText(count: number, onlyConvoys: boolean): string {
  return onlyConvoys ? `×${count}` : String(count);
}
