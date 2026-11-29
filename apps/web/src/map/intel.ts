// Lagebild auf der Karte: Kartennebel (leichte graublaue Überlagerung der Felder außerhalb jeder Sicht), gestrichelte
// Sensorgrenzen (Ausguck, Radar, Posten, Patrouillen, Bordsicht der Verbände, Sonar; eigene und der Allianz), fremde
// Verbände als Pfeil mit Größenklasse und Kurs, Radarposten und Wegpunkte der Planung (Stufe 2).
// Nebel feldweise (keine inverse Maske: die erzeugt in Pixi Randartefakte); die Ebene endet über eine normale Maske am
// Kartenrahmen. Die Sicht prüft dieselben Kreise in Projektions-km wie der Server (packages/game-core/src/intel.ts).
// Stufe 3: Satellitenstreifen (live: Nebel weg außer unter Wolken; nächster Überflug: gestrichelt mit Uhrzeit) –
// ebenfalls nur über die normale Maske am Kartenrahmen beschnitten, keine inversen Masken.
import { Container, Graphics, Text } from "pixi.js";
import { TEXT_RESOLUTION } from "./density.ts"; // Karte 2: Schrift in Gerätepixeldichte
import { COLS, ROWS, HEX_SIZE_KM, hexAtXY, hexCenterXY } from "@tidefront/world";
import { liveLevelAt, type SensorCircle, type SensorKind } from "@tidefront/game-core";
import { hexPoints } from "./terrain.ts";
import { anchorXY } from "./anchor.ts"; // Sensorringe, Verbände und Posten an den Zeichen (Ufer)
import { ALLY, INK, PAPER, RELATION_COLOR, SEE, SIEGEL, type Relation } from "./symbols.ts";
import { sensorRing } from "./sensor-ring.ts";
import { fmtAt } from "../lib/time.ts";
import { STACK_PRIO, attachPin, stackEntity, type StackEntity } from "./stack-layer.ts"; // Ruhige Karte: Stapel

/**
 * Lagebild-Schicht; rescale zeichnet die Reichweitenkreise für die aktuelle Zoomstufe, moving spart den Nebel um die
 * aktuellen Positionen der eigenen bewegten Sensoren aus (Seewege/C: die Aufhellung wandert mit, movers.ts).
 */
export type IntelLayer = Container & { rescale?: (sc: number, sel?: { col: number; row: number } | null) => void; moving?: (sights: readonly { x: number; y: number; km: number }[]) => void };

export interface MapIntel {
  fog: boolean;
  sensors: { col: number; row: number; km: number; kind: SensorKind; label: string; own: boolean; missionId?: number; strip?: { x0: number; x1: number; hidden: [number, number][] } }[];
  /** Stufe 3: Satelliten der Partei mit nächstem Überflug. */
  satellites?: { id: number; type: string; own: boolean; live: { x0: number; x1: number } | null; next: { x0: number; x1: number; atMs: number } | null }[];
}

export interface MapFleetIn {
  id: number;
  col: number;
  row: number;
  heading: number;
  size: "klein" | "mittel" | "gross";
  relation: string | null;
  /** Nur getauchte U-Boote (Sonar oder optischer Satellit): Zeichen gestrichelt, Buchstabe mit „U“. */
  submerged?: boolean;
  intel: { age: string };
}

/** Sensoren, die mit einem Verband wandern. */
const MOVING = new Set(["patrouille", "aufklaerer", "verband", "flug"]);
/** Bewegte Sensoren, deren Nebel-Aussparung die Karte selbst mitführt (movers.ts liefert Position und Reichweite). */
const FOLLOWED = new Set(["patrouille", "verband"]);
/** Kantenlänge eines Nebel-Blocks in Feldern: nur Blöcke mit geänderten Feldern werden neu gezeichnet. */
const CHUNK = 8;

/** Graublau des Kartennebels. */
const FOG = 0x5d6f82;

function circles(intel: MapIntel): SensorCircle[] {
  return intel.sensors.map((s) => {
    if (!s.strip) return { kind: s.kind, km: s.km, ...hexCenterXY(s.col, s.row) };
    // Streifen: unter Wolken verdeckte Felder (optisch) kommen vom Server.
    const hidden = new Set(s.strip.hidden.map(([c, r]) => `${c},${r}`));
    const blocked = hidden.size ? (x: number, y: number) => { const h = hexAtXY(x, y); return hidden.has(`${h.col},${h.row}`); } : undefined;
    return { kind: s.kind, km: 0, x: 0, y: 0, strip: { x0: s.strip.x0, x1: s.strip.x1, blocked } };
  });
}

/** Kartenhöhe in Projektions-km (für die senkrechten Streifenlinien; die Maske schneidet am Rahmen ab). */
const MAP_TOP = -HEX_SIZE_KM;
const MAP_BOTTOM = ROWS * 1.5 * HEX_SIZE_KM;

/** Gestrichelte senkrechte Linie (Pixi kennt keine Strichelung). */
function dashedV(g: Graphics, x: number, dash: number, gap: number): void {
  for (let y = MAP_TOP; y < MAP_BOTTOM; y += dash + gap) g.moveTo(x, y).lineTo(x, Math.min(MAP_BOTTOM, y + dash));
}

const clock = (ms: number) => fmtAt(ms); // einheitlich: „18:00“, „morgen 06:00“

/**
 * Nebel und Sensorgrenzen in Weltkoordinaten (einmal je Datenstand gezeichnet). Ruhige Karte: Reichweitenkreise nur für
 * das gewählte Feld (`allRings` = Schalter „Alle Reichweiten“ zeigt alle); Satellitenstreifen immer. `followed`: Missionen, deren eigene
 * Bordsicht/Patrouille die Karte mit der aktuellen Position nachführt (movers.ts) – deren Server-Kreise zählen für
 * den Nebel nicht, stattdessen spart moving() die aktuellen Kreise aus (nur die betroffenen Blöcke werden neu gezeichnet).
 */
export function buildIntelLayer(intel: MapIntel, clip: () => Graphics, allRings: boolean, followed: ReadonlySet<number> = new Set()): IntelLayer {
  const root = new Container() as IntelLayer;
  const fogRoot = new Container();
  const lines = new Graphics();
  root.addChild(fogRoot, lines);
  const isFollowed = (s: MapIntel["sensors"][number]) => s.own && s.missionId !== undefined && followed.has(s.missionId) && FOLLOWED.has(s.kind);
  const sensors = circles({ ...intel, sensors: intel.sensors.filter((s) => !isFollowed(s)) });
  if (intel.fog) {
    // Felder außerhalb jeder (festen) Sicht; je Block ein Graphics mit einem Polygon je Feld und einer Füllung.
    const fogged = new Uint8Array(COLS * ROWS);
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      const p = hexCenterXY(col, row);
      if (!liveLevelAt(sensors, p.x, p.y, "object")) fogged[row * COLS + col] = 1;
    }
    let lit = new Uint8Array(COLS * ROWS);
    const ccols = Math.ceil(COLS / CHUNK);
    const chunks: Graphics[] = [];
    for (let i = 0; i < ccols * Math.ceil(ROWS / CHUNK); i++) { const g = new Graphics(); chunks.push(g); fogRoot.addChild(g); }
    const draw = (ci: number) => {
      const g = chunks[ci];
      g.clear();
      const c0 = (ci % ccols) * CHUNK;
      const r0 = Math.floor(ci / ccols) * CHUNK;
      let any = false;
      for (let row = r0; row < Math.min(ROWS, r0 + CHUNK); row++) for (let col = c0; col < Math.min(COLS, c0 + CHUNK); col++) {
        const i = row * COLS + col;
        if (!fogged[i] || lit[i]) continue;
        const p = hexCenterXY(col, row);
        g.poly(hexPoints(p.x, p.y, HEX_SIZE_KM + 0.6));
        any = true;
      }
      if (any) g.fill({ color: FOG, alpha: 0.26 });
    };
    const chunkOf = (i: number) => Math.floor(Math.floor(i / COLS) / CHUNK) * ccols + Math.floor((i % COLS) / CHUNK);
    root.moving = (sights) => {
      const next = new Uint8Array(COLS * ROWS);
      for (const s of sights) {
        // Nur Felder im Umkreis (Begrenzungsrechteck des Kreises), Test wie liveLevelAt.
        const r0 = Math.max(0, Math.floor((s.y - s.km) / (1.5 * HEX_SIZE_KM)) - 1);
        const r1 = Math.min(ROWS - 1, Math.ceil((s.y + s.km) / (1.5 * HEX_SIZE_KM)) + 1);
        for (let row = r0; row <= r1; row++) {
          const c0 = hexAtXY(s.x - s.km, row * 1.5 * HEX_SIZE_KM).col - 1;
          const c1 = hexAtXY(s.x + s.km, row * 1.5 * HEX_SIZE_KM).col + 1;
          for (let col = Math.max(0, c0); col <= Math.min(COLS - 1, c1); col++) {
            const p = hexCenterXY(col, row);
            if ((p.x - s.x) ** 2 + (p.y - s.y) ** 2 <= s.km * s.km) next[row * COLS + col] = 1;
          }
        }
      }
      const dirty = new Set<number>();
      for (let i = 0; i < next.length; i++) if (next[i] !== lit[i] && fogged[i]) dirty.add(chunkOf(i));
      lit = next;
      for (const ci of dirty) draw(ci);
    };
    for (let ci = 0; ci < chunks.length; ci++) draw(ci);
    // Bis zum ersten Takt der Karte: die Server-Positionen der nachgeführten Sensoren.
    root.moving(intel.sensors.filter(isFollowed).map((s) => ({ ...hexCenterXY(s.col, s.row), km: s.km })));
  }
  {
    // Stufe 3: live Satellitenstreifen (durchgehend gestrichelt) und der nächste Überflug je Satellit (lang gestrichelt).
    for (const s of intel.sensors) {
      if (!s.strip) continue;
      dashedV(lines, s.strip.x0, 18, 10);
      dashedV(lines, s.strip.x1, 18, 10);
      lines.stroke({ color: s.kind === "radarsatellit" ? SEE : INK, width: 1.4, pixelLine: true, alpha: s.own ? 0.95 : 0.6 });
    }
    for (const sat of intel.satellites ?? []) {
      if (!sat.next || sat.live) continue;
      dashedV(lines, sat.next.x0, 40, 30);
      dashedV(lines, sat.next.x1, 40, 30);
      lines.stroke({ color: sat.type === "radar" ? SEE : INK, width: 1.2, pixelLine: true, alpha: 0.5 });
      const t = new Text({ text: `Überflug ${clock(sat.next.atMs)}`, style: { fontFamily: "'JetBrains Mono', monospace", fontSize: HEX_SIZE_KM * 0.6, fill: INK } });
      t.alpha = 0.7;
      t.anchor.set(0.5, 0);
      t.position.set((sat.next.x0 + sat.next.x1) / 2, HEX_SIZE_KM * 0.4);
      root.addChild(t);
    }
    // Reichweitenkreise mit fester Bildschirmbreite: bei jeder Zoomstufe neu gezeichnet (rescale).
    const rings = new Graphics();
    root.addChild(rings);
    const own = intel.sensors.filter((x) => !x.strip && !(x.own && MOVING.has(x.kind)));
    root.rescale = (sc: number, sel?: { col: number; row: number } | null) => {
      rings.clear();
      for (const s of own) {
        if (!allRings && !(sel && sel.col === s.col && sel.row === s.row)) continue; // nur das Ausgewählte
        // Eigene Verbände auf See zeichnet movers.ts mit wanderndem Kreis; hier nur Häfen, Posten und Fremde der Allianz.
        const c = anchorXY(s.col, s.row); // Hafen am Ufer: Ring um das Hafenzeichen (Nebel rechnet weiter mit der Feldmitte)
        const radar = s.kind === "radar" || s.kind === "posten";
        const color = radar ? SEE : s.kind === "sonar" ? ALLY : INK;
        const faint = s.kind === "sonar" || s.kind === "flug" ? 0.7 : 1;
        sensorRing(rings, c.x, c.y, s.km, sc, { color, alpha: (s.own ? 0.85 : 0.55) * faint, fill: s.own ? 0.045 : 0.025, dash: s.own ? 12 : 6 });
      }
    };
  }
  const mask = clip();
  root.addChild(mask);
  root.mask = mask;
  return root;
}

const SIZE_SCALE = { klein: 0.8, mittel: 1, gross: 1.25 } as const;
const SIZE_LETTER = { klein: "K", mittel: "M", gross: "G" } as const;

/** Fremder Verband: Pfeil in Kursrichtung (Farbe nach Verhältnis, ohne Erkennung Tinte), Buchstabe der Größenklasse. */
export function fleetArrow(f: MapFleetIn): Container {
  const c = new Container();
  const g = new Graphics();
  const color = f.relation === null ? INK : f.relation === "kartell" ? SIEGEL : RELATION_COLOR[(f.relation as Relation)] ?? SEE;
  const k = SIZE_SCALE[f.size] ?? 1;
  g.circle(0, 0, 11 * k).fill({ color: PAPER, alpha: f.submerged ? 0.6 : 0.9 }).stroke({ color, width: f.submerged ? 0.8 : 1.3, alpha: 0.9 });
  const arrow = new Graphics();
  arrow.poly([0, -10 * k, 6 * k, 6 * k, 0, 2.5 * k, -6 * k, 6 * k]).fill({ color });
  arrow.rotation = (f.heading * Math.PI) / 180;
  c.addChild(g, arrow);
  const t = new Text({ text: `${SIZE_LETTER[f.size] ?? "?"}${f.submerged ? "·U" : ""}`, style: { fontFamily: "'JetBrains Mono', monospace", fontSize: 8, fill: INK, fontWeight: "600" } });
  t.resolution = TEXT_RESOLUTION;
  t.anchor.set(0.5, 0);
  t.position.set(0, 12 * k);
  c.addChild(t);
  // Bekannt (nicht mehr live): blasser.
  c.alpha = f.intel.age === "live" ? 1 : 0.45;
  return c;
}

/** Pfeile fremder Verbände als Kartenzeichen (Bildschirmgröße wie die übrigen Zeichen). */
const SIZE_TEXT = { klein: "klein", mittel: "mittel", gross: "groß" } as const;

export function buildFleetLayer(fleets: MapFleetIn[]): { root: Container; pinned: { obj: Container; min?: number; ent?: StackEntity }[] } {
  const root = new Container();
  const pinned: { obj: Container; min?: number; ent?: StackEntity }[] = [];
  for (const f of fleets) {
    const p = anchorXY(f.col, f.row); // im Hafen: am Hafenzeichen
    const s = fleetArrow(f);
    s.position.set(p.x, p.y);
    root.addChild(s);
    const label = `Fremder Verband (${SIZE_TEXT[f.size] ?? f.size}${f.submerged ? ", getaucht" : ""})`;
    pinned.push(attachPin(stackEntity(`flotte:${f.id}`, STACK_PRIO.fleet, [{ label, hex: () => ({ col: f.col, row: f.row }) }]), { obj: s, min: 0.12 }));
  }
  return { root, pinned };
}

export interface MapPostIn {
  id: number;
  col: number;
  row: number;
  own: boolean;
  offline: boolean | null;
  intel: { age: string } | null;
}

/** Radarposten: kleiner Mast mit Bogen (eigene Tinte, fremde Siegelrot; aus = blass). */
export function postSymbol(p: MapPostIn): Container {
  const c = new Container();
  const color = p.own ? SEE : SIEGEL;
  const g = new Graphics();
  g.circle(0, 0, 9).fill({ color: PAPER, alpha: 0.95 }).stroke({ color, width: 1.3 });
  g.moveTo(0, 5).lineTo(0, -3).stroke({ color, width: 1.6 });
  g.arc(0, -3, 5, Math.PI * 1.15, Math.PI * 1.85).stroke({ color, width: 1.4 });
  c.addChild(g);
  c.alpha = p.offline ? 0.45 : p.intel && p.intel.age !== "live" ? 0.55 : 1;
  return c;
}

export function buildPostLayer(posts: MapPostIn[]): { root: Container; pinned: { obj: Container; min?: number; ent?: StackEntity }[] } {
  const root = new Container();
  const pinned: { obj: Container; min?: number; ent?: StackEntity }[] = [];
  for (const p of posts) {
    const xy = anchorXY(p.col, p.row);
    const s = postSymbol(p);
    s.position.set(xy.x, xy.y);
    root.addChild(s);
    const label = p.own ? "Eigener Radarposten" : "Fremder Radarposten";
    pinned.push(attachPin(stackEntity(`posten:${p.id}`, STACK_PRIO.post, [{ label, hex: () => ({ col: p.col, row: p.row }) }]), { obj: s, min: 0.12 }));
  }
  return { root, pinned };
}

/**
 * Wegpunkte bzw. Ziele der Planung (Patrouille, Kampagne): nummerierte Ringe, verbunden in Reihenfolge; als Runde
 * (Patrouille) zurück zum ersten Punkt. Weltkoordinaten; endet über die Maske am Kartenrahmen.
 */
export function buildMarkLayer(marks: { col: number; row: number }[], loop: boolean, clip: () => Graphics): Container {
  const root = new Container();
  const g = new Graphics();
  root.addChild(g);
  const pts = marks.map((m) => anchorXY(m.col, m.row)); // Ziele (Häfen, Nester) am Zeichen
  if (pts.length > 1) {
    g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    if (loop && pts.length > 2) g.lineTo(pts[0].x, pts[0].y);
    g.stroke({ color: SIEGEL, width: 4, alpha: 0.85 });
  }
  pts.forEach((p, i) => {
    g.circle(p.x, p.y, HEX_SIZE_KM * 0.55).fill({ color: PAPER, alpha: 0.95 }).stroke({ color: SIEGEL, width: 4 });
    const t = new Text({ text: String(i + 1), style: { fontFamily: "'JetBrains Mono', monospace", fontSize: HEX_SIZE_KM * 0.7, fill: SIEGEL, fontWeight: "700" } });
    t.anchor.set(0.5);
    t.position.set(p.x, p.y);
    root.addChild(t);
  });
  const mask = clip();
  root.addChild(mask);
  root.mask = mask;
  return root;
}
