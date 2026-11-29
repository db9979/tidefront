// Aufklärung eines Spielerhafens: Stationierte Verbündete (Gäste, Allianz-Ops) verteidigen bei einem Angriff mit (Server:
// withGuests). Seit dem Nutzerentscheid 29.11.2026 meldet die Aufklärung sie mit – Besitzer und Einheiten je nach Sicht:
// klare Sicht und Spionage genau, Nebel (weather.fogScoutFrom) auf 5 gerundet wie die Einheiten des Hafens, dichter Nebel
// (fogScoutHeavy) nur die Größenklasse (klein/mittel/groß wie bei Verbänden, intel.sizeSmallMax/sizeMediumMax).
// Probekampf und „kleinster Verband“ rechnen bekannte Gäste mit (withScoutGuests); nur als Größenklasse bekannte Gäste
// bleiben ein Hinweis unter „Nicht berücksichtigt“.
import type { Balance, Counts, DefenderInput } from "./types.ts";
import { roughCount } from "./resolution.ts";
import { fleetSize, type FleetSize, type IntelBalance } from "./intel.ts";

export interface ScoutGuest {
  /** Name des Besitzers. */
  owner: string;
  /** Einheiten genau (klare Sicht, Spionage) bzw. gerundet (Nebel); fehlt bei dichtem Nebel. */
  units?: Counts;
  /** Nur die Größenklasse (dichter Nebel). */
  size?: FleetSize;
}

/** Was der Probekampf über die Gäste weiß: alle mit Einheiten, einige nur als Größenklasse, oder gar nichts (alter Bericht). */
export type GuestKnowledge = "counted" | "partial" | "unknown";

const total = (c: Counts) => Object.values(c).reduce((s, n) => s + Math.max(0, n), 0);

/** Größenklassen wie bei Verbänden; ohne Lagebild-Regeln 10/40. */
function sizes(balance: Balance): IntelBalance {
  return balance.intel ?? ({ sizeSmallMax: 10, sizeMediumMax: 40 } as IntelBalance);
}

/**
 * Gäste für das Lagebild der Aufklärung. `fog` = Nebel am Ziel (0 = klar; Spionage meldet immer genau). Gäste ohne Einheiten
 * fallen weg.
 */
export function scoutGuests(guests: { owner: string; units: Counts }[], balance: Balance, fog = 0): ScoutGuest[] {
  const wb = balance.weather;
  const blur = !!wb && fog >= wb.fogScoutFrom;
  const heavy = !!wb && fog >= wb.fogScoutHeavy;
  const out: ScoutGuest[] = [];
  for (const g of guests) {
    const units = Object.fromEntries(Object.entries(g.units).filter(([, n]) => n > 0));
    const n = total(units);
    if (n <= 0) continue;
    if (heavy) out.push({ owner: g.owner, size: fleetSize(n, sizes(balance)) });
    else if (blur) out.push({ owner: g.owner, units: Object.fromEntries(Object.entries(units).map(([id, c]) => [id, roughCount(c, false)])) });
    else out.push({ owner: g.owner, units });
  }
  return out;
}

/**
 * Verteidiger aus der Aufklärung mit den bekannten Gästen (Einheiten addiert, sie kämpfen unter den Werten des Gastgebers –
 * wie der Server). `guests` fehlt in Berichten vor dem 29.11.2026: dann „unknown“.
 */
export function withScoutGuests(defender: DefenderInput, guests: ScoutGuest[] | undefined): { defender: DefenderInput; guests: GuestKnowledge } {
  if (!guests) return { defender, guests: "unknown" };
  const units: Counts = { ...defender.units };
  let partial = false;
  for (const g of guests) {
    if (!g.units) { partial = true; continue; }
    for (const [id, n] of Object.entries(g.units)) units[id] = (units[id] ?? 0) + n;
  }
  return { defender: { ...defender, units }, guests: partial ? "partial" : "counted" };
}
