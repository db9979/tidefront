// Weltpolitik im Morgenbericht und auf der Rückkehrkarte (ENTSCHEIDUNGEN-8.md, „Gezeit-Zeile“): eine Zeile zur laufenden
// bzw. kommenden Gezeit (auch Sturmzeit) oder zum laufenden Seerat-Beschluss. Laufend geht vor kommend, die Gezeit vor
// dem Beschluss; kommend nur innerhalb von TIDE_HORIZON_MS. Ruhige See zählt nicht.
import { WIRKUNG_TEXT, type PolitikWindow } from "@tidefront/game-core";
import type { DbOrTx } from "@tidefront/db";
import { seasonPlan } from "./politik-core.ts";
import { effectName, whenText } from "./politik-run.ts";
import { registerSummarySection, type SummarySection } from "./summary.ts";

export const TIDE_HORIZON_MS = 36 * 3_600_000;

export interface TideLine {
  running: boolean;
  /** „Gezeit: Sturmzeit läuft bis Fr 14:00“ bzw. „… ab Sa 08:00“. */
  text: string;
  /** Satz für den Spieler (was jetzt zu tun ist). */
  sub: string;
  startMs: number;
  endMs: number;
  effect: string;
}

/** Wichtigstes Fenster zu nowMs (rein): laufend vor kommend, Gezeit vor Beschluss, frühestes zuerst. */
export function pickTide(windows: PolitikWindow[], nowMs: number, horizonMs = TIDE_HORIZON_MS, timeZone?: string): TideLine | null {
  const live = windows.filter((w) => w.effect !== "ruhig" && w.endMs > nowMs && w.startMs - nowMs <= horizonMs);
  const rank = (w: PolitikWindow) => (w.startMs <= nowMs ? 0 : 2) + (w.slot === "gezeit" && w.source === "plan" ? 0 : 1);
  const w = [...live].sort((a, b) => rank(a) - rank(b) || a.startMs - b.startMs)[0];
  if (!w) return null;
  const running = w.startMs <= nowMs;
  const label = w.slot === "gezeit" && w.source === "plan" ? "Gezeit" : "Seerat-Beschluss";
  const name = effectName(w.effect, w.good);
  return {
    running, startMs: w.startMs, endMs: w.endMs, effect: w.effect,
    text: running ? `${label}: ${name} läuft bis ${whenText(w.endMs, timeZone)}` : `${label}: ${name} ab ${whenText(w.startMs, timeZone)}`,
    sub: WIRKUNG_TEXT[w.effect]?.satz ?? "",
  };
}

export async function tideLine(db: DbOrTx, nowMs: number, horizonMs = TIDE_HORIZON_MS, timeZone?: string): Promise<TideLine | null> {
  return pickTide((await seasonPlan(db)).windows, nowMs, horizonMs, timeZone);
}

/** Abschnitt „Weltpolitik“ im Morgenbericht: die Gezeit-Zeile mit dem Satz für den Spieler. */
export const politikSummarySection: SummarySection = async (db, _playerId, _sinceMs, nowMs, timeZone) => {
  // Wie der übrige Morgenbericht in der Zeitzone des Spielers (vorher Spielzeit ohne Kennzeichnung).
  const t = await tideLine(db, nowMs, TIDE_HORIZON_MS, timeZone);
  return t ? { title: "Weltpolitik", lines: [`${t.text}. ${t.sub}`.trim()] } : null;
};

registerSummarySection(politikSummarySection);
