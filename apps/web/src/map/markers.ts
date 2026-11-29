// Zeichen für Stützpunkte, Nester und Wracks (aus HexMap.tsx ausgelagert). Jedes Objekt ist eine Einheit für die
// Stapel der ruhigen Karte (stack-layer.ts); der eigene Hafen liegt in der obersten Ebene (über Verbänden und Chips).
import type { Container } from "pixi.js";
import type { MapData } from "../lib/trpc.ts";
import { anchorXY } from "./anchor.ts"; // Karte 2: Küstenfelder am Ufer statt in der Feldmitte
import { INK, RELATION_COLOR, SIEGEL, diamondDot, dotSymbol, jammerMark, nameTag, nestSymbol, otherBaseSymbol, ownBaseSymbol, wreckSymbol } from "./symbols.ts";
import { LOD_NEAR, LOD_OVERVIEW, type Pinned } from "./lod.ts";
import { STACK_PRIO, attachPin, stackEntity, type StackEntity } from "./stack-layer.ts";
import type { Scene } from "../screens/HexMap.tsx";

/** Beschriftungs-Prioritäten: Meere > große Regionen > kleine Regionen > Häfen > fremde Stützpunkte. */
export const PRIO = { always: -1, ocean: 0, sea: 1, bigRegion: 2, region: 3, port: 4, base: 5 } as const;
/** Ab hier Namensschilder von Häfen und fremden Stützpunkten. */
export const LOD_NAMES = 0.4;

const NEST_TEXT = ["", "schwach besetzt", "kleine Bande", "befestigt", "Festung", "Hauptquartier", "Inselfestung"];

/** Zeichen neu aufbauen; Rückgabe: Einheiten für die Stapel. */
export function buildMarkers(s: Scene, data: MapData): StackEntity[] {
  for (const c of s.markerLayer.removeChildren()) c.destroy({ children: true });
  for (const c of s.ownLayer.removeChildren()) c.destroy({ children: true });
  s.pinnedMarkers = [];
  s.markerHexes = [];
  const ents: StackEntity[] = [];
  const add = (c: Container, col: number, row: number, pin: Omit<Pinned, "obj"> = {}, ent?: StackEntity, top = false) => {
    const p = anchorXY(col, row);
    s.markerHexes.push({ x: p.x, y: p.y, col, row });
    c.position.set(p.x, p.y);
    (top ? s.ownLayer : s.markerLayer).addChild(c);
    s.pinnedMarkers.push(attachPin(ent, { obj: c, floor: 0.5, ...pin }));
  };
  const unit = (key: string, prio: number, label: string, col: number, row: number, keep = false) => {
    const e = stackEntity(key, prio, [{ label, hex: () => ({ col, row }) }], keep);
    ents.push(e);
    return e;
  };
  // Detailstufen: Übersicht nur Punkte (Nester nach Stufe, fremde Häfen), ab mittlerer Stufe Zeichen, nah alles.
  // Lagebild: bekannte (nicht live gesehene) Objekte blasser, veraltete noch blasser.
  const faded = (c: Container, tag: { age: string } | null) => { if (tag && tag.age !== "live") c.alpha = tag.age === "veraltet" ? 0.4 : 0.6; return c; };
  for (const w of data.wrecks) add(faded(wreckSymbol(), w.intel), w.col, w.row, { min: LOD_NEAR }, unit(`wrack:${w.col},${w.row}`, STACK_PRIO.wreck, "Wrackfeld", w.col, w.row));
  for (const n of data.nests) {
    const e = unit(`nest:${n.col},${n.row}`, STACK_PRIO.nest,
      n.level === null ? "Piratennest – Stufe unbekannt" : n.empty ? `Piratennest Stufe ${n.level} (verlassen)` : `Piratennest Stufe ${n.level} · ${NEST_TEXT[n.level] ?? ""}`, n.col, n.row);
    // Kartell-Nester in der Übersicht als Rauten (Häfen sind Kreise), Größe nach Stufe; ohne Sicht klein und blass.
    if (n.level === null) add(diamondDot(INK, 2.4, 0.45), n.col, n.row, { max: LOD_OVERVIEW, fixed: true }, e);
    else if (!n.empty) add(faded(diamondDot(SIEGEL, 2.2 + n.level * 0.5, 0.8), n.intel), n.col, n.row, { max: LOD_OVERVIEW, fixed: true }, e);
    add(faded(nestSymbol(n.level, n.empty), n.intel), n.col, n.row, { min: LOD_OVERVIEW }, e);
  }
  for (const b of data.bases) {
    const rel = b.relation === "own" ? "neutral" : b.relation;
    const tag = nameTag(b.own ? b.name : `${b.name} · ${b.owner}`, b.own ? INK : RELATION_COLOR[rel]);
    if (b.own) {
      // Eigener Hafen: immer sichtbar und obenauf (eigene Ebene über Verbänden und Stapel-Chips).
      const e = unit(`hafen:${b.id}`, STACK_PRIO.own, `Dein Hafen ${b.name}`, b.col, b.row, true);
      add(ownBaseSymbol(), b.col, b.row, { prio: PRIO.always }, e, true);
      add(tag, b.col, b.row, { fixed: true, prio: PRIO.always }, e, true);
      continue;
    }
    const e = unit(`hafen:${b.id}`, STACK_PRIO.base, `Hafen ${b.name} · ${b.owner}`, b.col, b.row);
    // Übersicht: Punkt in der Farbe des Verhältnisses; Kriegsgegner etwas größer.
    add(dotSymbol(RELATION_COLOR[rel], rel === "krieg" ? 3.6 : 3, 0.95), b.col, b.row, { max: LOD_OVERVIEW, fixed: true, solid: true }, e);
    add(otherBaseSymbol(b.protection !== null, rel), b.col, b.row, { min: LOD_OVERVIEW, solid: true }, e); // Schilder weichen aus
    if ((b as { jammer?: boolean }).jammer) add(jammerMark(), b.col, b.row, { min: LOD_OVERVIEW }, e); // Stufe 3: Störsender erkannt
    add(tag, b.col, b.row, { min: LOD_NAMES, fixed: true, prio: PRIO.base }, e);
  }
  return ents;
}
