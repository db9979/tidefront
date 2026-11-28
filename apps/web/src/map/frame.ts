// Kartenrahmen und Kartenmaske (aus HexMap.tsx ausgelagert), Tippen auf Zeichen am Ufer (Karte 2).
import { Graphics } from "pixi.js";
import { hexAtXY } from "@tidefront/world";
import { MAP_BOUNDS } from "./gestures.ts";
import { INK } from "./symbols.ts";

/** Rechteck der Karte (Weltkoordinaten) als Maske für Ebenen, die nicht über den Rand hinaus zeichnen sollen. */
export function mapClip(): Graphics {
  const b = MAP_BOUNDS;
  return new Graphics().rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0).fill(0xffffff);
}

/** Kartenrahmen wie auf einer Seekarte: kräftige Außenlinie, feine Innenlinie, dazwischen ein schmaler Rand. */
export function chartFrame(): Graphics {
  const b = MAP_BOUNDS;
  const gap = (b.x1 - b.x0) * 0.004;
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  return new Graphics()
    .rect(b.x0, b.y0, w, h).stroke({ color: INK, width: 1, pixelLine: true, alpha: 0.55 })
    .rect(b.x0 - gap, b.y0 - gap, w + 2 * gap, h + 2 * gap).stroke({ color: INK, width: gap * 0.45, alpha: 0.8 });
}

/** Feld unter dem Tippen: zuerst ein Zeichen im Tippradius (es kann am Ufer im Nachbarfeld stehen), sonst das Feld. */
export function tappedHex(s: { markerHexes: { x: number; y: number; col: number; row: number }[] }, x: number, y: number, radius: number): { col: number; row: number } {
  let best: { col: number; row: number; d: number } | null = null;
  for (const m of s.markerHexes) {
    const d = Math.hypot(m.x - x, m.y - y);
    if (d <= radius && (!best || d < best.d)) best = { col: m.col, row: m.row, d };
  }
  return best ?? hexAtXY(x, y);
}

