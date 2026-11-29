// Ruhige Karte: Stapel auf der Pixi-Karte. Jedes Kartenobjekt (Hafen, Nest, Ereignis, Konvoibündel, eigener Verband …)
// ist eine „Einheit“ mit seinen Zeichen (Punkt der Übersicht, Zeichen, Schild) und Einträgen für die Auswahlliste.
// compute() bildet die Gruppen (map/stack.ts, Gitter statt paarweise) und blendet die übrigen Mitglieder einer Gruppe
// aus (lod.ts layout liest `hidden`); das wichtigste Zeichen bleibt stehen und bekommt einen Chip mit der Zahl. Linien
// schließen weiter an dessen Lage an (Positionen ändern sich nicht). Gerechnet wird nur bei Zoom-/Datenänderung und
// gedrosselt (HexMap: höchstens einmal je Sekunde) für die bewegten Verbände; place() setzt nur die Chips nach.
import { Container, Graphics, Text } from "pixi.js";
import { TEXT_RESOLUTION } from "./density.ts";
import { INK, PAPER } from "./symbols.ts";
import { pinScale, zoomAlpha, type Pinned } from "./lod.ts";
import { CHIP_SIDES, chipSide, stackChipText, stackGroups, type Rect } from "./stack.ts";

type Hex = { col: number; row: number };

/** Eintrag der Auswahlliste eines Stapels: Feld wählen (Infoblatt) oder Missionsblatt öffnen. */
export interface StackEntry {
  label: string;
  /** Feld, das gewählt wird (bei bewegten Zeichen zum Zeitpunkt des Tippens). */
  hex?: () => Hex;
  missionId?: number;
  /** Konvoi (Bündel gleicher Strecke: Chip „×n“). */
  convoy?: boolean;
}

export interface StackEntity {
  /** Stabil über Neuaufbauten (z. B. „nest:12“), damit Gruppen beim minütlichen Neubau gleich bleiben. */
  key: string;
  /** Lage des Zeichens (bewegte Zeichen: beim Rechnen gelesen). */
  obj: Container | null;
  /** Kleiner = wichtiger (bleibt sichtbar). */
  prio: number;
  /** Immer sichtbar, Anführer (eigener Hafen). */
  keep?: boolean;
  entries: StackEntry[];
  /** Zeichen der Einheit; leer = immer im Spiel (eigene Verbände, nicht über lod.ts). */
  pins: Pinned[];
  /** Hinter einem anderen Zeichen gestapelt (ausgeblendet). */
  hidden?: boolean;
}

/** Rangfolge: wer in einem Stapel sichtbar bleibt. */
export const STACK_PRIO = { own: 0, event: 1, base: 2, nest: 3, mission: 4, fleet: 5, convoy: 6, field: 7, post: 8, mine: 9, wreck: 10 } as const;

export function stackEntity(key: string, prio: number, entries: StackEntry[], keep = false): StackEntity {
  return { key, obj: null, prio, keep, entries, pins: [] };
}

/** Zeichen einer Einheit zuordnen (das erste bestimmt die Lage). */
export function attachPin<P extends { obj: Container }>(ent: StackEntity | undefined, p: P): P {
  if (!ent) return p;
  (p as P & { ent?: StackEntity }).ent = ent;
  ent.pins.push(p as unknown as Pinned);
  if (!ent.obj) ent.obj = p.obj;
  return p;
}

interface Group { lead: string; keys: string[]; entries: StackEntry[]; badge: Container; inner: Container; hw: number; side: readonly [number, number] }

/** Chip: Papierplakette mit Tintenrand und Zahl um (0, 0) (Bildschirm-Pixel); die Seite setzt compute(). */
function chip(text: string): { badge: Container; inner: Container; hw: number } {
  const badge = new Container();
  const inner = new Container();
  const t = new Text({ text, style: { fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fontWeight: "700", fill: PAPER } });
  t.resolution = TEXT_RESOLUTION;
  t.anchor.set(0.5);
  const w = Math.max(16, t.width + 8);
  const g = new Graphics()
    .roundRect(-w / 2 + 2.5, -8 + 2.5, w, 16, 8).fill({ color: INK, alpha: 0.25 }) // Andeutung des Stapels
    .roundRect(-w / 2, -8, w, 16, 8).fill({ color: INK }).stroke({ color: PAPER, width: 1.5 });
  inner.addChild(g, t);
  badge.addChild(inner);
  badge.label = "stapel";
  return { badge, inner, hw: w / 2 };
}

/**
 * Bildschirm-Rechtecke der sichtbaren Nachbarzeichen und -schilder um den Anführer (Pixel, relativ), für chipSide.
 * Eigener Hafen samt Namensschild zählt immer.
 */
function obstaclesAround(lead: StackEntity, ents: Iterable<StackEntity>, statics: readonly Pinned[], scale: number): Rect[] {
  const out: Rect[] = [];
  const lx = lead.obj!.x, ly = lead.obj!.y;
  const near = 90 / scale;
  const pin = (p: Pinned) => {
    if (p.obj.destroyed || (p.target ?? zoomAlpha(p, scale)) < 0.3) return;
    if (Math.abs(p.obj.x - lx) > near || Math.abs(p.obj.y - ly) > near) return;
    const b = p.box ?? p.obj.getLocalBounds();
    const f = p.obj.scale.x * scale;
    const cx = (p.obj.x - lx) * scale, cy = (p.obj.y - ly) * scale - p.obj.pivot.y * f;
    out.push({ x0: cx + b.minX * f, y0: cy + b.minY * f, x1: cx + b.maxX * f, y1: cy + b.maxY * f });
  };
  for (const e of ents) {
    if (e.hidden || !e.obj || e.obj.destroyed) continue;
    if (e === lead) { for (const p of e.pins) if (p.fixed && p.prio !== undefined) pin(p); continue; } // eigenes Namensschild
    if (e.pins.length === 0) {
      if (Math.abs(e.obj.x - lx) > near || Math.abs(e.obj.y - ly) > near) continue;
      const r = 11 * e.obj.scale.x * scale;
      const cx = (e.obj.x - lx) * scale, cy = (e.obj.y - ly) * scale;
      out.push({ x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r });
      continue;
    }
    for (const p of e.pins) pin(p);
  }
  for (const p of statics) if (p.solid) pin(p); // Handelshäfen
  return out;
}

export class Stacks {
  /** Ebene der Chips (über den Zeichen und Verbänden). */
  readonly layer = new Container();
  private groups: Group[] = [];
  private byKey = new Map<string, StackEntity>();
  private sig = "";

  /** Gruppen neu bilden; Rückgabe: Stapel haben sich geändert (dann neu layouten). */
  compute(ents: readonly StackEntity[], scale: number, statics: readonly Pinned[] = []): boolean {
    this.byKey = new Map(ents.map((e) => [e.key, e]));
    const shown = ents.filter((e) => e.obj && !e.obj.destroyed && (e.pins.length === 0 || e.pins.some((p) => zoomAlpha(p, scale) > 0.3)));
    const groups = stackGroups(shown.map((e) => ({ key: e.key, x: e.obj!.x, y: e.obj!.y, prio: e.prio, keep: e.keep })), scale);
    for (const e of ents) e.hidden = false;
    const multi: Pick<Group, "lead" | "keys" | "entries">[] = [];
    for (const g of groups) {
      for (const k of g.keys.slice(1)) this.byKey.get(k)!.hidden = true;
      const entries = g.keys.flatMap((k) => this.byKey.get(k)!.entries);
      if (entries.length > 1) multi.push({ lead: g.lead, keys: g.keys, entries });
    }
    const sig = multi.map((g) => `${g.keys.join("+")}=${g.entries.length}`).join("|");
    const same = sig === this.sig;
    if (same) {
      // Gleiche Gruppen: nur die Einträge (Texte, neue Einheiten nach Neubau) übernehmen.
      multi.forEach((g, i) => { this.groups[i].entries = g.entries; });
    } else {
      this.sig = sig;
      for (const c of this.layer.removeChildren()) c.destroy({ children: true });
      this.groups = multi.map((g) => {
        const c = chip(stackChipText(g.entries.length, g.entries.every((e) => e.convoy)));
        this.layer.addChild(c.badge);
        return { ...g, ...c, side: CHIP_SIDES[0] };
      });
    }
    // Chip weicht seitlich aus, wenn er ein Nachbarzeichen oder Namensschild (eigener Hafen) verdecken würde.
    // Nur hier (Zoom-/Datenänderung, höchstens einmal je Sekunde), nicht in jedem Takt.
    const k = pinScale(scale) * scale;
    for (const g of this.groups) {
      const lead = this.byKey.get(g.lead);
      if (!lead?.obj || lead.obj.destroyed) continue;
      g.side = chipSide(obstaclesAround(lead, this.byKey.values(), statics, scale).map((r) => ({ x0: r.x0 / k, y0: r.y0 / k, x1: r.x1 / k, y1: r.y1 / k })), g.hw, 8);
      g.inner.position.set(g.side[0], g.side[1]);
    }
    return !same;
  }

  /** Chips an die (ggf. bewegten) Anführer setzen; nur Sichtbare. */
  place(scale: number): void {
    const k = pinScale(scale);
    for (const g of this.groups) {
      const ent = this.byKey.get(g.lead);
      const lead = ent?.obj;
      // Sichtbar, wenn ein Zeichen der Einheit zu sehen ist (Punkt der Übersicht oder Zeichen); Verbände direkt.
      const seen = (o: Container) => !o.destroyed && o.visible && o.alpha > 0.3;
      const ok = !!lead && !lead.destroyed && (ent!.pins.length === 0 ? seen(lead) : ent!.pins.some((p) => seen(p.obj)));
      g.badge.visible = ok;
      if (!ok) continue;
      g.badge.position.set(lead!.x, lead!.y);
      g.badge.scale.set(k);
    }
  }

  /** Stapel unter dem Tippen (Weltkoordinaten): nächster sichtbarer Anführer oder Chip im Radius. */
  hit(x: number, y: number, radius: number, scale: number): { entries: StackEntry[]; d: number; at: { x: number; y: number } } | null {
    let best: { entries: StackEntry[]; d: number; at: { x: number; y: number } } | null = null;
    const k = pinScale(scale);
    for (const g of this.groups) {
      const lead = this.byKey.get(g.lead)?.obj;
      if (!g.badge.visible || !lead) continue;
      const d = Math.min(Math.hypot(lead.x - x, lead.y - y), Math.hypot(lead.x + g.side[0] * k - x, lead.y + g.side[1] * k - y));
      if (d <= radius && (!best || d < best.d)) best = { entries: g.entries, d, at: { x: lead.x, y: lead.y } };
    }
    if (!best) return null;
    // Liegt ein einzelnes sichtbares Zeichen näher am Tippen, gilt das Tippen ihm (nicht dem Nachbarstapel).
    const leads = new Set(this.groups.map((g) => g.lead));
    for (const [key, e] of this.byKey) {
      if (leads.has(key) || e.hidden || !e.obj || e.obj.destroyed) continue;
      const vis = e.pins.length === 0 ? e.obj.visible : e.pins.some((p) => !p.obj.destroyed && p.obj.visible && p.obj.alpha > 0.3);
      if (vis && Math.hypot(e.obj.x - x, e.obj.y - y) < best.d) return null;
    }
    return best;
  }

  /** Prüfhilfe (E2E): Stapel mit Anführer, Mitgliedern und Lage. */
  probe(): { lead: string; keys: string[]; count: number; x: number; y: number; visible: boolean }[] {
    return this.groups.map((g) => {
      const o = this.byKey.get(g.lead)?.obj;
      return { lead: g.lead, keys: g.keys, count: g.entries.length, x: o?.x ?? 0, y: o?.y ?? 0, visible: g.badge.visible };
    });
  }

  isHidden(key: string): boolean {
    return !!this.byKey.get(key)?.hidden;
  }
}
