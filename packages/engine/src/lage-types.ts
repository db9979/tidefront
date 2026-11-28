// Lagezentrum (Basis → Lage): gemeinsame Typen und kleine Helfer für lage.ts und lage-wait.ts.
// Entscheidung „Lagezentrum“ (packages/game-core/ENTSCHEIDUNGEN-5.md).
import type { BaseRow } from "./store.ts";

/** Sprungziel einer Zeile; die Oberfläche (apps/web/src/components/lage) setzt es um. */
export type LageJump =
  | { to: "map"; col: number; row: number; baseId: number | null; missionId?: number; convoyId?: number; eventId?: number }
  | { to: "building"; baseId: number; id: string }
  | { to: "base"; baseId: number }
  | { to: "research" }
  | { to: "troops"; baseId: number; seg: "einsatz" | "ausbilden" | "abwehr" }
  | { to: "contracts" }
  | { to: "report"; id: number }
  | { to: "rewards"; where: "basis" | "erfolge" }
  | { to: "alliance" } // TST-15: Allianz → Mitglieder (Beitrittsanfragen, Einladungen)
  | { to: "politik" }; // Weltpolitik: Abschnitt „Weltpolitik“ auf der Lage (Gezeit, Seerat, Paktangebot)

export interface LageRow {
  /** Stabiler Schlüssel (React, Tests). */
  key: string;
  /** Art (für Tests und Gruppierung), z. B. angriff, ankunft, rueckkehr, konvoi, bau, ausbildung, vertrag, nachfrist. */
  kind: string;
  /** Zeitpunkt (Countdown), null bei Zuständen ohne Termin. */
  atMs: number | null;
  icon: string;
  text: string;
  /** Zweite Zeile: Hafen, Herkunft, Vorwarnzeit … Platzhalter {t0}, {t1} … (auch in `text`) stehen für Zeitpunkte aus `subAt`. */
  sub: string | null;
  /**
   * Zeitpunkte (ms) für die Platzhalter in `text` und `sub`: Die Oberfläche setzt sie in derselben Zeitzone wie die Uhrzeit rechts
   * ein (vorher fertige Spielzeit im Text, rechts Gerätezeit – zwei Uhrzeiten in einer Zeile, Prüfbericht W-7).
   */
  subAt?: number[];
  /** alarm: rot (Angriff, Nachfrist, Mangel), gut: grün (abholbereit). */
  tone: "alarm" | "gut" | null;
  /** Zählt für die Zahl am Navigationszeichen „Meldungen“. */
  urgent: boolean;
  /** Fortschrittsbalken (Unterwegs): von–bis. */
  progress: { fromMs: number; toMs: number } | null;
  jump: LageJump | null;
}

export interface LageUrgent {
  attacks: number;
  grace: number;
  idleQueues: number;
  /** Serverseitig gezählte abholbare Belohnungen (Erfolge, Wochenziele); Tagesbefehle/Auftragsbuch zählt die Oberfläche. */
  rewards: number;
  /** Dieselben Belohnungen nach Quelle (TST-16), damit der Text nur Quellen mit Anzahl nennt. */
  rewardSources?: { achievements: number; weekly: number };
  /** Schlüssel der dringenden Einträge: die Oberfläche zählt nur, was seit dem letzten Öffnen der Lage neu ist. */
  keys: string[];
}

export const HOUR_MS = 3_600_000;
/** „Gleich / heute“: Termine bis so weit voraus. */
export const SOON_MS = 24 * HOUR_MS;

export function row(r: Partial<LageRow> & Pick<LageRow, "key" | "kind" | "icon" | "text">): LageRow {
  return { atMs: null, sub: null, tone: null, urgent: false, progress: null, jump: null, ...r };
}

/** Hafenname für die zweite Zeile – nur mit mehreren Häfen nötig, sonst null. */
export function harborSub(bases: BaseRow[], id: number | null | undefined): string | null {
  if (bases.length < 2 || id == null) return null;
  return bases.find((b) => b.id === id)?.name ?? null;
}
