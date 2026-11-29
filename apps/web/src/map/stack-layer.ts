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
import { stackChipText, stackGroups } from "./stack.ts";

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

interface Group { lead: string; keys: string[]; entries: StackEntry[]; badge: Container }

/** Chip: Papierplakette mit Tintenrand und Zahl, rechts oben am Zeichen (Bildschirm-Pixel). */
function chip(text: string): Container {
  const c = new Container();
  const t = new Text({ text, style: { fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, fontWeight: "700", fill: PAPER } });
  t.resolution = TEXT_RESOLUTION;
  t.anchor.set(0.5);
  const w = Math.max(16, t.width + 8);
  const g = new Graphics()
    .roundRect(12 - w / 2 + 2.5, -15 + 2.5, w, 16, 8).fill({ color: INK, alpha: 0.25 }) // Andeutung des Stapels
    .roundRect(12 - w / 2, -15, w, 16, 8).fill({ color: INK }).stroke({ color: PAPER, width: 1.5 });
  t.position.set(12, -7);
  c.addChild(g, t);
  c.label = "stapel";
  return c;
}

export class Stacks {
  /** Ebene der Chips (über den Zeichen und Verbänden). */
  readonly layer = new Container();
  private groups: Group[] = [];
  private byKey = new Map<string, StackEntity>();
  private sig = "";

  /** Gruppen neu bilden; Rückgabe: Stapel haben sich geändert (dann neu layouten). */
  compute(ents: readonly StackEntity[], scale: number): boolean {
    this.byKey = new Map(ents.map((e) => [e.key, e]));
    const shown = ents.filter((e) => e.obj && !e.obj.destroyed && (e.pins.length === 0 || e.pins.some((p) => zoomAlpha(p, scale) > 0.3)));
    const groups = stackGroups(shown.map((e) => ({ key: e.key, x: e.obj!.x, y: e.obj!.y, prio: e.prio, keep: e.keep })), scale);
    for (const e of ents) e.hidden = false;
    const multi: Omit<Group, "badge">[] = [];
    for (const g of groups) {
      for (const k of g.keys.slice(1)) this.byKey.get(k)!.hidden = true;
      const entries = g.keys.flatMap((k) => this.byKey.get(k)!.entries);
      if (entries.length > 1) multi.push({ lead: g.lead, keys: g.keys, entries });
    }
    const sig = multi.map((g) => `${g.keys.join("+")}=${g.entries.length}`).join("|");
    if (sig === this.sig) {
      // Gleiche Gruppen: nur die Einträge (Texte, neue Einheiten nach Neubau) übernehmen.
      multi.forEach((g, i) => { this.groups[i].entries = g.entries; });
      return false;
    }
    this.sig = sig;
    for (const c of this.layer.removeChildren()) c.destroy({ children: true });
    this.groups = multi.map((g) => {
      const badge = chip(stackChipText(g.entries.length, g.entries.every((e) => e.convoy)));
      this.layer.addChild(badge);
      return { ...g, badge };
    });
    return true;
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
    const off = 12 * pinScale(scale);
    for (const g of this.groups) {
      const lead = this.byKey.get(g.lead)?.obj;
      if (!g.badge.visible || !lead) continue;
      const d = Math.min(Math.hypot(lead.x - x, lead.y - y), Math.hypot(lead.x + off - x, lead.y - off - y));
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
