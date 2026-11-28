// Missionsplanung → Einschätzung gegen ein Nest: Feuerkraft, Urteil aus dem Probekampf (gleiche Rechnung und Seeds,
// nachgeladen), Laderaum-Anteil. Mit Lagebild rechnet sie die Besatzung zur Ankunft (Erholung 5 %/h, Prüfbericht K-1).
import { useEffect, useState } from "react";
import { combatWeatherOf, modValue, type CombatWeather, type Modifiers, type WeatherBalance } from "@tidefront/game-core";
import type { Balance } from "../lib/trpc.ts";
import { fmtNum } from "../lib/names.ts";
import { Card } from "../ui.tsx";

type Arrival = { wind: number; clouds: number; forecast?: { wind: [number, number]; clouds: [number, number] } };
const mid = (r: [number, number]) => (r[0] + r[1]) / 2;
/** Kampfwetter aus der Ankunftsvorhersage der Vorschau (Mitte der Spanne), undefined ohne Wetter. */
export function arrivalCombatWeather(a: Arrival | undefined, wb: WeatherBalance | undefined): CombatWeather | undefined {
  if (!a || !wb) return undefined;
  return combatWeatherOf(a.forecast ? { wind: mid(a.forecast.wind), clouds: mid(a.forecast.clouds) } : a, wb);
}

/** Siegchance wie im Probekampf (nachgeladen, gleiche Rechnung und Seeds); null solange sie rechnet. */
function useProbeRate(units: Record<string, number>, level: number, lagebild: unknown, modifiers: unknown, versorgungsmangel: boolean, weather: CombatWeather | undefined, balance: Balance, atMs: number | undefined): number | null {
  const [rate, setRate] = useState<number | null>(null);
  const sig = JSON.stringify([units, level, lagebild, modifiers, versorgungsmangel, weather, lagebild ? atMs ?? null : null]);
  useEffect(() => {
    let off = false;
    setRate(null);
    void import("../lib/sim-nest.ts").then(({ nestProbeRate }) => {
      if (off) return;
      setRate(nestProbeRate({ units, versorgungsmangel, ...(modifiers ? { modifiers: modifiers as never } : {}) }, level, lagebild as never, balance, weather, atMs));
    });
    return () => { off = true; };
  }, [sig, balance]);
  return rate;
}

/**
 * Einschätzung gegen ein Nest: Feuerkraft zur See und an Land im Vergleich, das Urteil aus derselben Rechnung wie der
 * Probekampf (Siegchance mit Wetter, Modifikatoren und Admiral) – kein Widerspruch zwischen beiden.
 */
export function Strength({ balance, units, level, lagebild, weather, modifiers, versorgungsmangel, onRate, atMs }: { balance: Balance; units: Record<string, number>; level: number; lagebild?: unknown; weather?: CombatWeather; modifiers?: unknown; versorgungsmangel: boolean; onRate?: (r: number | null) => void; atMs?: number }) {
  // Lagebild: Besatzung zum ANKUNFTSZEITPUNKT (sie erholt sich bis dahin); ohne Vorschau gegen den Stand jetzt.
  const rate = useProbeRate(units, level, lagebild ?? null, modifiers ?? null, versorgungsmangel, weather, balance, atMs);
  useEffect(() => { onRate?.(rate); return () => onRate?.(null); }, [rate]); // eslint-disable-line react-hooks/exhaustive-deps
  const nest = balance.pirates.nestLevels[String(level)] as Record<string, unknown> | undefined;
  if (!nest) return null;
  const all = { ...balance.units, ...balance.npcUnits } as Balance["units"];
  let sea = 0, land = 0, enemySea = 0, enemyLand = 0, space = 0, troops = 0, subs = 0, enemyHunt = 0, batteries = 0, cargo = 0;
  for (const [id, n] of Object.entries(units)) {
    const u = all[id];
    if (!u) continue;
    // U-Boote: Torpedos wirken gegen Schnellboote nur mit ihrem (kleinen) Bonusfaktor.
    if (u.branch === "see") sea += u.attack.see * n * (u.submerged ? u.bonus.schnellboot ?? 1 : 1);
    if (u.submerged) subs += n;
    if (u.branch === "land") { land += u.attack.land * n; troops += (u.size ?? 0) * n; }
    space += (u.troopSpace ?? 0) * n;
    cargo += (u.cargo ?? 0) * n;
  }
  // v1.35 (M-02/M-13): Laderaum-Anteil – wie viel der festen Nestbeute (100 % bis zum Beutewachstum) der Verband fasst.
  // Laderaum und feste Beute wie im Kampf: mit Logistik-Forschung/Admiral (cargo) und Beute-Bonus für Nester (nestLoot).
  cargo *= modValue(modifiers as Modifiers | undefined, "cargo");
  const lootUnits = Object.values((nest.loot ?? {}) as Record<string, number>).reduce((a, v) => a + (Number(v) || 0), 0) * modValue(modifiers as Modifiers | undefined, "nestLoot");
  const lootMax = (balance.pirates as { living?: { lootMax?: number } }).living?.lootMax ?? 1;
  const fit = (g: number) => lootUnits > 0 ? Math.min(1, cargo / (lootUnits * g)) : 1;
  for (const [id, v] of Object.entries(nest)) {
    if (typeof v !== "number" || v <= 0) continue;
    const u = all[id];
    const d = balance.defenses[id];
    if (u?.branch === "see") enemySea += u.attack.see * v;
    enemyHunt += ((u ?? d)?.attack?.uboot ?? 0) * v;
    if (d?.attack && d.attack.see > 0) batteries += v;
    if (u?.branch === "land") enemyLand += u.attack.land * v;
    if (d?.attack) { enemySea += d.attack.see * v; enemyLand += d.attack.land * v; }
  }
  const rows: [string, number, number][] = [["See", sea, enemySea], ["Land", land, enemyLand]];
  const noLanding = space === 0 || troops === 0;
  const probe = rate === null ? "" : ` (Probekampf: ${fmtNum(Math.round(rate * 100))} % Siegchance)`;
  const verdict = noLanding ? ["Ohne Landungsschiff und Truppen kein Sieg und keine Beute.", "text-red-300"]
    : rate === null ? ["Einschätzung rechnet …", "text-slate-400"]
    : rate >= 0.8 ? [`Gute Aussichten${probe}.`, "text-emerald-300"] : rate >= 0.5 ? [`Knapp – mit Verlusten rechnen${probe}.`, "text-brass-300"] : rate >= 0.1 ? [`Riskant – der Verband ist wohl zu schwach${probe}.`, "text-red-300"] : [`Aussichtslos – der Verband ist zu schwach${probe}.`, "text-red-300"];
  return (
    <Card title="Einschätzung">
      <div className="space-y-2 text-sm">
        {rows.map(([name, own, enemy]) => (
          <div key={name}>
            <div className="flex justify-between text-xs text-slate-400"><span>Feuerkraft {name}</span><span className="tabular-nums">{fmtNum(own)} gegen {fmtNum(enemy)}</span></div>
            <div className="flex h-1.5 overflow-hidden bg-navy-950">
              <div className="bg-sea-400" style={{ width: `${(own / Math.max(1, own + enemy)) * 100}%` }} />
              <div className="bg-red-500 flex-1" />
            </div>
          </div>
        ))}
        <p className={`font-semibold ${verdict[1]}`} data-testid="einschaetzung">{verdict[0]}</p>
        {!noLanding && lootUnits > 0 && (
          <p className="text-xs text-slate-300" data-testid="laderaum-anteil">
            Laderaum {fmtNum(cargo)} für {fmtNum(lootUnits)} Beute{lootMax > 1 ? ` (gewachsen bis ${fmtNum(Math.round(lootUnits * lootMax))})` : ""}: passt zu {fmtNum(Math.round(fit(1) * 100))} %{lootMax > 1 ? ` bzw. ${fmtNum(Math.round(fit(lootMax) * 100))} %` : ""}{fit(lootMax) < 1 ? " – mehr Landungsschiffe nehmen mehr mit." : "."}
          </p>
        )}
        {subs > 0 && (
          <p className="text-xs text-slate-300">
            {enemyHunt > 0 ? "Das Nest hat U-Jagd: auch U-Boote können sinken." : "Das Nest hat keine U-Jagd: deine U-Boote sind dort nicht zu treffen."}
            {batteries > 0 ? " Küstenbatterien treffen sie nicht, werden aber auch nicht von Torpedos getroffen – sie schießen weiter auf die Schiffe über Wasser." : ""}
          </p>
        )}
        <p className="text-xs text-slate-400">Balken: Angriffswerte ohne Zufall, Boni und Lebenspunkte. Das Urteil kommt aus dem Probekampf (50 Durchläufe, mit Wetter am Ziel). Eine Aufklärung zeigt die Besatzung genau.</p>
      </div>
    </Card>
  );
}

