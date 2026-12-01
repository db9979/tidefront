// Texte der Missionsplanung und verwandter Anzeigen, die genau dem Server-Verhalten folgen müssen (Prüfberichte
// Kampf/Wirtschaft 2026-11): rein, damit Unit-Tests sie prüfen können.
import { fmtSeconds } from "./time.ts";
import { fmtNum } from "./names.ts";

/** Dauer einer Ausbildung/Forschung: mit Strom-Prognose (länger als die Nenndauer → „Strommangel“), sonst die Nenndauer. */
export function poweredDurationText(nominalSec: number, poweredSec: number | null): string {
  if (poweredSec === null || poweredSec <= nominalSec * 1.01) return fmtSeconds(nominalSec);
  return `${fmtSeconds(poweredSec)} (Strommangel, sonst ${fmtSeconds(nominalSec)})`;
}

/**
 * Paarbremse: `pairFights` = Zahl der BISHERIGEN Kämpfe im Fenster (game-core pvp.ts pairFactor(n) gilt für den Kampf,
 * vor dem schon n lagen) – dieser Kampf ist also der (n + 1).
 */
export function pairBrakeText(pairFights: number, pairFactor: number, name: string, windowHours: number, fmtFactor: (f: number) => string): string {
  return pairFactor > 0
    ? `Paarbremse: ${pairFights + 1}. Kampf mit ${name} in ${windowHours} h – zählt nur ${fmtFactor(pairFactor)} für die Wertung.`
    : `Paarbremse: schon ${pairFights} Kämpfe mit ${name} in ${windowHours} h – dieser zählt nicht für die Wertung.`;
}

/** Zeilen der Vorschau je Missionsart: Reisezeit, Treibstoff (samt Verpflegung), Ankunft/Rückkehr wie planMission sie rechnet. */
export function previewLines(type: string, p: { travelSeconds: number; fuelCost: number; rationCost?: number; arriveAtMs: number; returnAtMs: number }, fmt: (ms: number) => string): { travel: string; fuel: string; times: string } {
  const travel = fmtSeconds(p.travelSeconds);
  const fuel = fmtNum(p.fuelCost);
  const lines = previewFuelLines(type, p, travel, fuel, fmt);
  return p.rationCost ? { ...lines, fuel: `${lines.fuel} · Verpflegung ${fmtNum(p.rationCost)} Proviant` } : lines;
}

function previewFuelLines(type: string, p: { arriveAtMs: number; returnAtMs: number }, travel: string, fuel: string, fmt: (ms: number) => string): { travel: string; fuel: string; times: string } {
  switch (type) {
    case "verlegung": // nur Hinfahrt (returnAtMs = arriveAtMs), Treibstoff einfach
      return { travel: `Reisezeit ${travel} (nur hin)`, fuel: `Treibstoff ${fuel} (nur hin)`, times: `Ankunft ${fmt(p.arriveAtMs)} – der Verband bleibt dort` };
    case "gruendung": // Kolonieschiff bleibt, nur das Geleit kehrt heim
      return { travel: `Reisezeit ${travel} je Richtung`, fuel: `Treibstoff ${fuel} (Kolonieschiff nur hin, Geleit hin und zurück)`, times: `Ankunft ${fmt(p.arriveAtMs)} · Geleit zurück ${fmt(p.returnAtMs)}` };
    case "stationierung": // bleibt bis zum Rückruf
      return { travel: `Reisezeit ${travel} je Richtung`, fuel: `Treibstoff ${fuel} (hin und zurück)`, times: `Ankunft ${fmt(p.arriveAtMs)} – bleibt bis zum Rückruf` };
    case "besetzen": // nach einem Sieg bleibt die Besatzung, der Rest fährt heim
      return { travel: `Reisezeit ${travel} je Richtung`, fuel: `Treibstoff ${fuel} (hin und zurück)`, times: `Ankunft ${fmt(p.arriveAtMs)} · zurück ${fmt(p.returnAtMs)} (nach einem Sieg bleibt die Besatzung)` };
    default:
      return { travel: `Reisezeit ${travel} je Richtung`, fuel: `Treibstoff ${fuel} (hin und zurück)`, times: `Ankunft ${fmt(p.arriveAtMs)} · zurück ${fmt(p.returnAtMs)}` };
  }
}

/**
 * Transport (K-10): Jeder Transport fährt als Konvoi (commands.ts → createConvoy) – das Kartell fängt ab, Kriegsgegner
 * gezielt; ohne Geleit geht dann ein Teil der Ladung verloren.
 */
export function transportConvoyText(b: { convoys?: { cartelMaxChance?: number; lossShareUnescorted?: number } }): string {
  const max = Math.round((b.convoys?.cartelMaxChance ?? 0.12) * 100);
  const loss = Math.round((b.convoys?.lossShareUnescorted ?? 0.3) * 100);
  return `Der Transport fährt als Konvoi: Das Kartell fängt mit bis zu ${max} % Chance ab (mehr bei weiter Fahrt und wertvoller Ladung), Kriegsgegner gezielt. Ohne Geleit gehen dann etwa ${loss} % der Ladung verloren; gutgeschrieben wird bei Ankunft, was ankommt.`;
}

