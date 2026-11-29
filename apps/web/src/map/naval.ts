// See: Minen, Blockade und Konvois auf der Karte im Kupferstich-Stil: Minenfeld (gestrichelter Kreis mit Seemine),
// Blockade (Kettenring um den Hafen), Konvoi (Route über Wasser als Linienzug und Frachtschiff, das entlang der Route
// fährt – dieselbe Rechnung wie der Server: game-core convoyPosition). Fremde Konvois in Sensorreichweite (Lagebild)
// ohne Route an der gemeldeten Position. Linien in Weltkoordinaten (km), Zeichen in Bildschirmgröße (Gegenskalierung
// durch HexMap, wie bei den Weltereignissen).
import { Container, Graphics, Text } from "pixi.js";
import { TEXT_RESOLUTION } from "./density.ts"; // Karte 2: Schrift in Gerätepixeldichte
import { hexAtXY, hexCenterXY, routePointsXY } from "@tidefront/world";
import { anchorXY, pointOnMap, routePointsOnMap } from "./anchor.ts"; // Linien und Symbole an den Hafenzeichen
import { convoyXY, type MapConvoy } from "../lib/convoy.ts";
import { fmtDuration, serverNow } from "../lib/time.ts";
import { ALLY, INK, PAPER, SIEGEL, SEE } from "./symbols.ts";
import { convoyBundles } from "./stack.ts"; // Ruhige Karte: Konvois gleicher Strecke bündeln
import { STACK_PRIO, attachPin, stackEntity, type StackEntity } from "./stack-layer.ts";

type XY = { x: number; y: number };

export interface MapNaval {
  minefields: { id: number; col: number; row: number; strength: number; own: boolean; allied: boolean }[];
  blockades: { id: number; col: number; row: number; endsAtMs: number; role: string }[];
  convoys: MapConvoy[];
  rules?: { mines: { fieldRadiusKm: number } | null };
}

const SERIF = "Newsreader, Georgia, 'Times New Roman', serif";


function tag(text: string, color: number, y: number): Container {
  const c = new Container();
  const t = new Text({ text: text.toUpperCase(), style: { fontFamily: SERIF, fontSize: 9, fill: color, fontWeight: "600", letterSpacing: 1 } });
  t.resolution = TEXT_RESOLUTION;
  t.anchor.set(0.5, 0);
  const w = t.width + 8;
  c.addChild(new Graphics().rect(-w / 2, y, w, t.height + 2).fill({ color: PAPER }).stroke({ color, width: 1 }), t);
  t.position.set(0, y + 1);
  return c;
}

/** Seemine: Kugel mit Hörnern. */
export function mineSymbol(color: number): Container {
  const c = new Container();
  const g = new Graphics();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6).lineTo(Math.cos(a) * 9.5, Math.sin(a) * 9.5);
  }
  g.stroke({ color: INK, width: 1.4 });
  g.circle(0, 0, 6.5).fill({ color }).stroke({ color: INK, width: 1.2 });
  g.circle(-2, -2, 1.6).fill({ color: PAPER, alpha: 0.8 });
  c.addChild(g);
  return c;
}

/** Blockade: Kettenring aus Gliedern um den Hafen. */
export function blockadeRing(color: number): Container {
  const c = new Container();
  const g = new Graphics();
  const r = 22;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    g.ellipse(Math.cos(a) * r, Math.sin(a) * r, i % 2 ? 3.4 : 2.2, i % 2 ? 2.2 : 3.4).stroke({ color, width: 1.4 });
  }
  c.addChild(g);
  return c;
}

/** Frachtschiff im Seitenriss. */
export function convoySymbol(color: number): Container {
  const c = new Container();
  const g = new Graphics();
  g.poly([-9, 0, 9, 0, 6, 4.5, -7, 4.5]).fill({ color }).stroke({ color: INK, width: 1 });
  g.rect(-5, -4, 4, 4).fill({ color: PAPER }).stroke({ color: INK, width: 0.9 });
  g.rect(0, -3, 3.5, 3).fill({ color: PAPER }).stroke({ color: INK, width: 0.9 });
  g.moveTo(5.5, 0).lineTo(5.5, -6).stroke({ color: INK, width: 1 });
  c.addChild(g);
  return c;
}

function dashedLine(g: Graphics, pts: { x: number; y: number }[], dash: number): void {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const k = Math.max(1, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / (dash * 2)));
    for (let j = 0; j < k; j++) {
      const t0 = j / k, t1 = (j + 0.5) / k;
      g.moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0).lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1);
    }
  }
}

/** Restzeit im einheitlichen Format (lib/time.ts); das Kartenbild wird minütlich neu gebaut (HexMap). */
function hours(ms: number): string {
  return fmtDuration(Math.max(1000, ms));
}

/** Eintrag der Auswahlliste eines Konvois (Feld an der Position zum Zeitpunkt des Tippens). */
function convoyEntry(c: MapConvoy, now: number) {
  const who = c.own ? "Eigener Konvoi" : c.enemy ? "Feindlicher Konvoi" : `Konvoi (${c.size === "gross" ? "groß" : c.size})`;
  const eta = c.arriveAtMs !== null ? ` · Ankunft in ${hours(c.arriveAtMs - now)}` : "";
  return { label: `${who}${eta}`, convoy: true, hex: () => { const p = convoyXY(c, serverNow()); return hexAtXY(p.x, p.y); } };
}

export function buildNavalLayer(n: MapNaval, now: number): { root: Container; pinned: { obj: Container; min?: number; ent?: StackEntity }[] } {
  const root = new Container();
  const lines = new Graphics();
  root.addChild(lines);
  const pinned: { obj: Container; min?: number; ent?: StackEntity }[] = [];
  let ent: StackEntity | undefined;
  const pin = (obj: Container, x: number, y: number, min?: number) => {
    obj.position.set(x, y);
    root.addChild(obj);
    pinned.push(attachPin(ent, { obj, min }));
  };
  const radius = n.rules?.mines?.fieldRadiusKm ?? 35;
  for (const f of n.minefields) {
    const p = anchorXY(f.col, f.row); // vor einem Hafen: am Hafenzeichen
    const color = f.own ? INK : f.allied ? ALLY : SIEGEL;
    ent = stackEntity(`mine:${f.id}`, STACK_PRIO.mine, [{ label: f.own ? "Eigenes Minenfeld" : "Minenfeld", hex: () => ({ col: f.col, row: f.row }) }]);
    for (let i = 0; i < 20; i++) lines.arc(p.x, p.y, radius, (i * Math.PI) / 10, (i * Math.PI) / 10 + 0.18).moveTo(p.x, p.y);
    lines.stroke({ color, width: 1, pixelLine: true, alpha: 0.85 });
    pin(mineSymbol(f.own || f.allied ? PAPER : SIEGEL), p.x, p.y, 0.08);
  }
  ent = undefined; // Blockade: Kettenring und Schild um das Hafenzeichen, ohne Stapel
  for (const b of n.blockades) {
    const p = anchorXY(b.col, b.row); // Kettenring um das Hafenzeichen
    const color = b.role === "own" ? INK : SIEGEL;
    pin(blockadeRing(color), p.x, p.y);
    pin(tag(`Blockade · ${hours(b.endsAtMs - now)}`, color, 30), p.x, p.y, 0.12);
  }
  const ships: { c: MapConvoy; obj: Container; centers: XY[]; drawn: XY[] }[] = [];
  // Ruhige Karte: Konvois mit gleichem Start und Ziel (gleiche Richtung) als ein Zeichen an der vordersten Position;
  // die Strecke nur einmal, gedämpft. Tippen zeigt die Liste der Konvois des Bündels (stack-layer.ts, Chip „×n“).
  const byId = new Map(n.convoys.map((c) => [c.id, c]));
  for (const b of convoyBundles(n.convoys, now)) {
    const c = byId.get(b.lead)!;
    const color = c.enemy ? SIEGEL : c.own ? SEE : INK;
    ent = stackEntity(`konvoi:${Math.min(...b.ids)}`, STACK_PRIO.convoy, b.ids.map((id) => convoyEntry(byId.get(id)!, now)));
    // Linie über die Feldmitten (wie der Server), gezeichnet mit den Enden auf Handelshafen bzw. Hafenzeichen.
    const centers = c.route && c.route.length >= 2 ? routePointsXY({ hexes: c.route })
      : c.from && c.to ? [hexCenterXY(c.from.col, c.from.row), hexCenterXY(c.to.col, c.to.row)] : [];
    const drawn = routePointsOnMap(centers);
    if (drawn.length >= 2) dashedLine(lines, drawn, 7);
    lines.stroke({ color, width: 1, pixelLine: true, alpha: 0.4 });
    const at = pointOnMap(convoyXY(c, now), centers, drawn);
    const ship = convoySymbol(c.escorted ? INK : c.own || c.enemy ? color : PAPER);
    pin(ship, at.x, at.y, 0.08);
    ships.push({ c, obj: ship, centers, drawn });
    if (!c.own && !c.enemy) pin(tag(`Konvoi · ${c.size === "gross" ? "groß" : c.size}`, INK, 10), at.x, at.y, 0.12);
  }
  // Fahrt entlang der Route: alle 2 s neu setzen (gleiche Rechnung wie der Server); endet mit der Ebene.
  const moving = ships.filter((s) => s.c.departAtMs !== null);
  if (moving.length > 0) {
    const timer = setInterval(() => {
      const t = serverNow();
      for (const s of moving) { const p = pointOnMap(convoyXY(s.c, t), s.centers, s.drawn); s.obj.position.set(p.x, p.y); }
    }, 2000);
    root.once("destroyed", () => clearInterval(timer));
  }
  return { root, pinned };
}
