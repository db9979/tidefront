// Gelände im Stil einer Admiralitätskarte (Karte 2, nach 0.50): weiches Rasterbild nur für Flächen (Tiefentönung,
// Relief – terrain-raster.ts), alles Scharfe als Vektor in fester Bildschirmbreite: Küstenlinie mit Küstensaum,
// Tiefenlinien (Isobathen, die äußere gestrichelt), kleine Inseln, zartes Hexraster. Das Landbild ist mit der
// Vektor-Landfläche maskiert – scharfe Küste bei jedem Zoom und jeder Pixeldichte.
import { CanvasSource, Container, Graphics, Matrix, Rectangle, Sprite, Texture, type FillInput } from "pixi.js";
import { MAP_BOUNDS } from "./gestures.ts";
import { COLS, HEX_SIZE_KM, ROWS, hexCenterXY, terrainAt } from "@tidefront/world";
import { coastGeometry, nearestShore, xyOf, type XY } from "./coastline.ts";
import { ScreenLines, clipPaths, clipPolygon } from "./linework.ts";
import { COLORS, H, KM_PX, W, X0, Y0, terrainRaster } from "./terrain-raster.ts";

export { xyOf };

export function hexPoints(cx: number, cy: number, size: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ((60 * i - 30) * Math.PI) / 180;
    pts.push(cx + size * Math.cos(a), cy + size * Math.sin(a));
  }
  return pts;
}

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

export interface TerrainLayers {
  root: Container;
  /** Zartes Hexraster; Deckkraft je Zoom setzt der Aufrufer. */
  grid: Container;
  /** Linien- und Rasterkacheln außerhalb des Sichtbereichs (Weltkoordinaten) ausblenden. */
  cull: (view: { x0: number; y0: number; x1: number; y1: number }) => void;
  /** Linien in fester Bildschirmbreite an den Zoom anpassen (bei größeren Änderungen neu aufgebaut). */
  setOverview: (scale: number) => void;
}

function sprite(c: HTMLCanvasElement): Sprite {
  // Mipmaps: in der Übersicht sauber verkleinert; Bild auf den Kartenrahmen zugeschnitten.
  const source = new CanvasSource({ resource: c, autoGenerateMipmaps: true, scaleMode: "linear", mipmapFilter: "linear", maxAnisotropy: 4 });
  const b = MAP_BOUNDS;
  const fx = Math.max(0, Math.floor((b.x0 - X0) / KM_PX));
  const fy = Math.max(0, Math.floor((b.y0 - Y0) / KM_PX));
  const fw = Math.min(W - fx, Math.ceil((b.x1 - b.x0) / KM_PX));
  const fh = Math.min(H - fy, Math.ceil((b.y1 - b.y0) / KM_PX));
  const s = new Sprite(new Texture({ source, frame: new Rectangle(fx, fy, fw, fh) }));
  s.position.set(X0 + fx * KM_PX, Y0 + fy * KM_PX);
  s.scale.set(KM_PX);
  return s;
}

/** Kleine Inseln: Fläche in Weltgröße, aber nie kleiner als ~1,6 Bildschirmpixel; Tintenrand. */
class Islets {
  readonly g = new Graphics();
  private built = -1;
  private list: { x: number; y: number; r: number }[];
  constructor(list: { x: number; y: number; r: number }[]) { this.list = list; }
  update(scale: number): void {
    if (this.built > 0 && Math.abs(Math.log(scale / this.built)) < Math.log(1.25)) return;
    this.built = scale;
    this.g.clear();
    for (const s of this.list) this.g.circle(s.x, s.y, Math.max(s.r, 1.6 / scale));
    this.g.fill({ color: COLORS.land }).stroke({ color: COLORS.ink, width: 0.9 / scale, alpha: 0.85 });
  }
}

/** Relief, Küste, Tiefenlinien und Hexraster in Weltkoordinaten (km), auf den Kartenrahmen zugeschnitten. */
export function buildTerrain(onUpdate?: () => void): TerrainLayers {
  const root = new Container();
  const geo = coastGeometry();
  const b = MAP_BOUNDS;
  // Sofort: flaches Meer und flaches Land (Vektor), Küste und Küstensaum; das Rasterbild (Tiefentönung, Relief) und die
  // Tiefenlinien kommen nach, sobald sie in kleinen Schritten berechnet sind (terrain-raster.ts) – kein langer Block.
  const seaFlat = new Graphics().rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0).fill(COLORS.sea);
  const land = new Graphics();
  const drawLand = (fill: FillInput) => {
    land.clear();
    geo.land.forEach((r, i) => {
      const c = clipPolygon(r, b);
      if (c.length < 3) return;
      land.poly(c.flatMap((p) => [p.x, p.y])).fill(fill);
      if (i === 0) for (const h of geo.holes) { const ch = clipPolygon(h, b); if (ch.length >= 3) land.poly(ch.flatMap((p) => [p.x, p.y])).cut(); }
    });
  };
  drawLand(COLORS.land);

  const lines = new Container(); // alles mit fester Bildschirmbreite, auf den Kartenrahmen zugeschnitten
  const shores = clipPaths(geo.shores, b);
  const layers = [
    // Küstensaum auf der Seeseite (die innere Hälfte deckt das Land)
    new ScreenLines(shores, { color: 0x6f9aa6, px: 9, alpha: 0.16 }),
    new ScreenLines(shores, { color: 0x5d8796, px: 4, alpha: 0.22 }),
  ];
  const coast = new ScreenLines(shores, { color: COLORS.ink, px: 1.25, alpha: 0.92 });
  const islets = new Islets(geo.islets);
  root.addChild(seaFlat);
  for (const l of layers) lines.addChild(l.g);
  root.addChild(lines, land, coast.g, islets.g);
  let lastScale = 0;
  let lastView: { x0: number; y0: number; x1: number; y1: number } | null = null;

  void terrainRaster().then((raster) => {
    if (root.destroyed) return;
    // Meer als Bild (auf den Kartenrahmen zugeschnitten), Land als Vektorfläche mit dem Landbild als Textur
    // (Weltkoordinaten): scharfe Küstenkante ohne Maske – Masken kosten je Bild einen Durchgang über die Fläche.
    const sea = sprite(raster.sea);
    root.addChildAt(sea, root.getChildIndex(seaFlat) + 1);
    seaFlat.visible = false;
    const landTex = Texture.from(new CanvasSource({ resource: raster.land, autoGenerateMipmaps: true, scaleMode: "linear", mipmapFilter: "linear", maxAnisotropy: 4 }));
    drawLand({ texture: landTex, textureSpace: "global", matrix: new Matrix().scale(KM_PX, KM_PX).translate(X0, Y0) });
    const iso = raster.isobaths;
    const isoLayers = [
      new ScreenLines(clipPaths(iso.far, b), { color: COLORS.isobath, px: 0.8, alpha: 0.55, dash: [5, 4] }),
      new ScreenLines(clipPaths(iso.mid, b), { color: COLORS.isobath, px: 0.8, alpha: 0.6 }),
      new ScreenLines(clipPaths(iso.near, b), { color: COLORS.isobath, px: 0.9, alpha: 0.7 }),
    ];
    isoLayers.forEach((l, i) => { lines.addChildAt(l.g, i); layers.unshift(l); if (lastView) l.cull(lastView); if (lastScale) l.update(lastScale, true); });
    onUpdate?.();
  });

  // Hexraster: Haarlinien (1 Gerätepixel) in Kacheln (ausblendbar außerhalb des Sichtbereichs); Deckkraft setzt der Aufrufer
  const grid = new Container();
  const gridTiles: { g: Graphics; r: { x0: number; y0: number; x1: number; y1: number } }[] = [];
  const GT = 8; // Felder je Kachelkante
  for (let r0 = 0; r0 < ROWS; r0 += GT) for (let c0 = 0; c0 < COLS; c0 += GT) {
    const g = new Graphics();
    for (let row = r0; row < Math.min(ROWS, r0 + GT); row++) for (let col = c0; col < Math.min(COLS, c0 + GT); col++) {
      const { x, y } = hexCenterXY(col, row);
      g.poly(hexPoints(x, y, HEX_SIZE_KM));
    }
    g.stroke({ color: COLORS.ink, width: 1, pixelLine: true, alpha: 1 });
    const a = hexCenterXY(c0, r0), z = hexCenterXY(Math.min(COLS, c0 + GT) - 1, Math.min(ROWS, r0 + GT) - 1);
    gridTiles.push({ g, r: { x0: a.x - 2 * HEX_SIZE_KM, y0: a.y - HEX_SIZE_KM, x1: z.x + 2 * HEX_SIZE_KM, y1: z.y + HEX_SIZE_KM } });
    grid.addChild(g);
  }
  grid.alpha = 0;
  root.addChild(grid);
  const cull = (v: { x0: number; y0: number; x1: number; y1: number }) => {
    lastView = v;
    for (const l of [...layers, coast]) l.cull(v);
    for (const t of gridTiles) t.g.visible = t.r.x1 >= v.x0 && t.r.x0 <= v.x1 && t.r.y1 >= v.y0 && t.r.y0 <= v.y1;
  };

  // Neuaufbau erst, wenn der Zoom kurz ruht (Zwei-Finger-Zoom ruckelt sonst); bei sehr großem Sprung sofort.
  let timer: ReturnType<typeof setTimeout> | null = null;
  let built = 0;
  const rebuild = (scale: number) => {
    built = scale;
    lastScale = scale;
    for (const l of layers) l.update(scale);
    coast.update(scale);
    islets.update(scale);
  };
  const setOverview = (scale: number) => {
    if (timer) clearTimeout(timer);
    if (built === 0 || Math.abs(Math.log(scale / built)) > Math.log(2.5)) { rebuild(scale); return; }
    timer = setTimeout(() => { timer = null; if (!root.destroyed) rebuild(scale); }, 140);
  };
  return { root, grid, setOverview, cull };
}
