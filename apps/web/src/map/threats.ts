// Bedrohungen eigener Rohstofffelder auf der Karte (engine fields-threats.ts, docs/REGELN-FELDER.md): Warnring wie am
// eigenen Hafen (symbols.ts alertRing, Siegelrot) mit Schild „Kartell · 9 Schnellboote · 21:20“ bzw.
// „<Spieler> · Angriff · 21:20“. Erkannte Spielerangriffe mit bekannter Position: gestrichelte Kurslinie vom Verband
// zum Feld. Kartellangriffe haben keine Route – nur Ring und Schild. Texte auch für Feldblatt und „Meine Felder“.
import type { Container, Graphics } from "pixi.js";
import { hexCenterXY } from "@tidefront/world";
import { SIEGEL, alertRing, nameTag } from "./symbols.ts";
import { countLabel, fmtNum } from "../lib/names.ts";
import { fmtAt } from "../lib/time.ts";

type XY = { x: number; y: number };

export interface MapThreat {
  key: string;
  type: "kartell" | "spieler";
  arriveAtMs: number;
  attacker: string;
  units: Record<string, number> | null;
  from: { col: number; row: number } | null;
}

/** Stärke, soweit bekannt: Kartell „9 Schnellboote“; Spielerangriffe ohne Stärke (die Warnmeldung nennt keine). */
export function threatStrength(t: MapThreat): string | null {
  if (!t.units) return null;
  const parts = Object.entries(t.units).filter(([, n]) => n > 0).map(([id, n]) => `${fmtNum(n)} ${countLabel(id, n)}`);
  return parts.length > 0 ? parts.join(", ") : null;
}

/** Wer: „Kartell“ bzw. Name des Angreifers. */
export function threatWho(t: MapThreat): string {
  return t.type === "kartell" ? "Kartell" : t.attacker;
}

/** Kartenschild: „Kartell · 9 Schnellboote · 21:20“ bzw. „Rivale · Angriff · 21:20“. */
export function threatText(t: MapThreat, nowMs?: number): string {
  return `${threatWho(t)} · ${threatStrength(t) ?? "Angriff"} · ${fmtAt(t.arriveAtMs, nowMs)}`;
}

function dashedLine(g: Graphics, a: XY, b: XY, dash: number): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.floor(len / (dash * 2)));
  for (let k = 0; k < n; k++) {
    const t0 = (k * 2 * dash) / len;
    const t1 = Math.min(1, ((k * 2 + 1) * dash) / len);
    g.moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0).lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1);
  }
}

/**
 * Warnring und Schild am Feldzeichen (`at`), Kurslinien erkannter Spielerverbände in `lines` (Weltkoordinaten).
 * Liefert die Zeichen in Bildschirmgröße (Ring, Schild ab Zoom 0,08) für die Ebene der Felder.
 */
export function threatPins(threats: readonly MapThreat[], at: XY, lines: Graphics): { obj: Container; min?: number; fixed?: boolean }[] {
  if (threats.length === 0) return [];
  for (const t of threats) {
    if (!t.from) continue;
    const p = hexCenterXY(t.from.col, t.from.row);
    if (Math.hypot(p.x - at.x, p.y - at.y) < 1) continue;
    dashedLine(lines, p, at, 6);
    lines.stroke({ color: SIEGEL, width: 1.4, pixelLine: true, alpha: 0.85 });
    lines.circle(p.x, p.y, 3).stroke({ color: SIEGEL, width: 1, pixelLine: true });
  }
  const ring = alertRing();
  ring.label = "feld-bedrohung";
  ring.position.set(at.x, at.y);
  const first = threats[0];
  const more = threats.length > 1 ? ` (+${threats.length - 1})` : "";
  const tag = nameTag(`${threatText(first)}${more}`, SIEGEL, -50); // über dem Ring: darunter stehen Hafennamen
  tag.position.set(at.x, at.y);
  return [{ obj: ring }, { obj: tag, min: 0.08, fixed: true }]; // Schild in fester Bildschirmgröße wie Namen
}
