// Karte 2: Linien in fester Bildschirmbreite (Küste, Tiefenlinien, Küstensaum). Pixi rechnet Strichbreiten in
// Weltkoordinaten; damit eine Küste bei jedem Zoom gleich fein und scharf bleibt, wird die Geometrie bei größeren
// Zoomänderungen (Faktor ≥ 1,25) mit Breite = Pixel / Maßstab neu aufgebaut. Optional gestrichelt (in Bildschirmpixeln).
import { Container, Graphics } from "pixi.js";
import type { XY } from "./coastline.ts";
import { simplify } from "./contours.ts";

export interface LineStyle {
  color: number;
  /** Breite in CSS-Pixeln. */
  px: number;
  alpha: number;
  /** Strichelung in CSS-Pixeln [Strich, Lücke]. */
  dash?: [number, number];
  closed?: boolean;
}

const STEP = Math.log(1.25);
/** Kachelgröße (km) für das Ausblenden außerhalb des Sichtbereichs. */
const TILE = 700;

export interface Rect { x0: number; y0: number; x1: number; y1: number }

/**
 * Linien in fester Bildschirmbreite, in Kacheln zerlegt: Kacheln außerhalb des Sichtbereichs werden nicht gezeichnet
 * (cull), und beim Neuaufbau werden die Linienzüge auf die Bildschirmauflösung vereinfacht (Toleranz 0,5 px) – in der
 * Übersicht bleiben so nur wenige Punkte übrig. Ecken abgeschrägt (bevel) statt gerundet: viel weniger Dreiecke.
 */
export class ScreenLines {
  readonly g = new Container();
  private built = -1;
  private style: LineStyle;
  private tiles: { g: Graphics; paths: XY[][]; r: Rect; at: number }[] = [];
  private view: Rect | null = null;

  constructor(paths: XY[][], style: LineStyle) {
    this.style = style;
    const byTile = new Map<string, XY[][]>();
    for (const p0 of paths) {
      const p = style.closed && p0.length > 2 ? [...p0, p0[0]] : p0;
      let cur: XY[] = [];
      let key = "";
      for (let i = 0; i < p.length; i++) {
        const q = p[i];
        const k = `${Math.floor(q.x / TILE)},${Math.floor(q.y / TILE)}`;
        if (k !== key && cur.length > 0) {
          cur.push(q); // Abschnitt bis zum ersten Punkt der nächsten Kachel, damit nichts fehlt
          if (cur.length > 1) (byTile.get(key) ?? byTile.set(key, []).get(key)!).push(cur);
          cur = [p[i - 1]];
        }
        key = k;
        cur.push(q);
      }
      if (cur.length > 1) (byTile.get(key) ?? byTile.set(key, []).get(key)!).push(cur);
    }
    for (const list of byTile.values()) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of list) for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
      const g = new Graphics();
      this.g.addChild(g);
      this.tiles.push({ g, paths: list, r: { x0, y0, x1, y1 }, at: -1 });
    }
  }

  /** Kacheln außerhalb des Rechtecks (Weltkoordinaten, mit Rand) ausblenden; neu sichtbare bei Bedarf aufbauen. */
  cull(view: Rect): void {
    this.view = view;
    for (const t of this.tiles) {
      t.g.visible = t.r.x1 >= view.x0 && t.r.x0 <= view.x1 && t.r.y1 >= view.y0 && t.r.y0 <= view.y1;
      if (t.g.visible && t.at !== this.built) this.build(t);
    }
  }

  /** Neuer Maßstab: sichtbare Kacheln sofort, verdeckte erst beim Sichtbarwerden neu aufbauen. */
  update(scale: number, force = false): void {
    if (!force && this.built > 0 && Math.abs(Math.log(scale / this.built)) < STEP) return;
    this.built = scale;
    for (const t of this.tiles) if (!this.view || t.g.visible) this.build(t);
  }

  private build(t: { g: Graphics; paths: XY[][]; at: number }): void {
    const scale = this.built;
    t.at = scale;
    const s = this.style;
    const tol = 0.5 / scale;
    const g = t.g;
    g.clear();
    for (const p0 of t.paths) {
      const p = simplify(p0, tol);
      if (p.length < 2) continue;
      if (s.dash) { dashed(g, p, s.dash[0] / scale, s.dash[1] / scale); continue; }
      g.moveTo(p[0].x, p[0].y);
      for (let i = 1; i < p.length; i++) g.lineTo(p[i].x, p[i].y);
    }
    g.stroke({ color: s.color, width: s.px / scale, alpha: s.alpha, join: "bevel", cap: "butt" });
  }
}

/** Linienzug als Strichfolge (Weltlängen on/off) in g einzeichnen. */
function dashed(g: Graphics, p: XY[], on: number, off: number): void {
  let draw = true;
  let left = on;
  for (let i = 1; i < p.length; i++) {
    let a = p[i - 1];
    const b = p[i];
    let seg = Math.hypot(b.x - a.x, b.y - a.y);
    while (seg > 0) {
      const t = Math.min(left, seg);
      const k = t / seg;
      const c = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      if (draw) g.moveTo(a.x, a.y).lineTo(c.x, c.y);
      left -= t;
      seg -= t;
      a = c;
      if (left <= 1e-9) { draw = !draw; left = draw ? on : off; }
    }
  }
}

/** Linienzüge auf ein Rechteck zuschneiden (Liang–Barsky je Abschnitt) – ersetzt teure Masken beim Zeichnen. */
export function clipPaths(paths: XY[][], r: Rect): XY[][] {
  const out: XY[][] = [];
  for (const p of paths) {
    let cur: XY[] = [];
    const flush = () => { if (cur.length > 1) out.push(cur); cur = []; };
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      let t0 = 0, t1 = 1;
      let ok = true;
      for (const [pp, q] of [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dy, a.y - r.y0], [dy, r.y1 - a.y]] as const) {
        if (pp === 0) { if (q < 0) { ok = false; break; } continue; }
        const t = q / pp;
        if (pp < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; }
      }
      if (!ok) { flush(); continue; }
      const s = { x: a.x + dx * t0, y: a.y + dy * t0 }, e = { x: a.x + dx * t1, y: a.y + dy * t1 };
      if (cur.length === 0 || t0 > 0) { flush(); cur.push(s); }
      cur.push(e);
      if (t1 < 1) flush();
    }
    flush();
  }
  return out;
}

/** Geschlossene Fläche auf ein Rechteck zuschneiden (Sutherland–Hodgman). */
export function clipPolygon(poly: XY[], r: Rect): XY[] {
  let out = poly;
  const edges: [(p: XY) => boolean, (a: XY, b: XY) => XY][] = [
    [(p) => p.x >= r.x0, (a, b) => ({ x: r.x0, y: a.y + ((b.y - a.y) * (r.x0 - a.x)) / (b.x - a.x) })],
    [(p) => p.x <= r.x1, (a, b) => ({ x: r.x1, y: a.y + ((b.y - a.y) * (r.x1 - a.x)) / (b.x - a.x) })],
    [(p) => p.y >= r.y0, (a, b) => ({ x: a.x + ((b.x - a.x) * (r.y0 - a.y)) / (b.y - a.y), y: r.y0 })],
    [(p) => p.y <= r.y1, (a, b) => ({ x: a.x + ((b.x - a.x) * (r.y1 - a.y)) / (b.y - a.y), y: r.y1 })],
  ];
  for (const [inside, cut] of edges) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[(i + src.length - 1) % src.length], b = src[i];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    if (out.length === 0) break;
  }
  return out;
}
