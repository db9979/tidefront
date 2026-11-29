// Felder: Block „Bedrohung“ im Feldblatt (Karte) und unter Truppen → Meine Felder – Art, Stärke (soweit bekannt),
// Ankunft als Uhrzeit mit Countdown. Daten: fields.view (engine fields-threats.ts); auf der Karte Warnring mit Schild.
import { fmtDuration, fmtTime, useNow } from "../lib/time.ts";
import { threatStrength, type MapThreat } from "../map/threats.ts";

export function FieldThreatBlock({ threats }: { threats: readonly MapThreat[] | undefined }) {
  const now = useNow();
  if (!threats || threats.length === 0) return null;
  return (
    <div className="mt-1 border-l-2 border-siegel pl-2" data-testid="field-threat">
      <div className="text-xs font-semibold text-siegel">Bedrohung</div>
      {threats.map((t) => {
        const strength = threatStrength(t);
        return (
          <div key={t.key} className="text-xs">
            <strong>{t.type === "kartell" ? "Kartellangriff" : `Angriff von ${t.attacker}`}</strong>
            {` · ${strength ?? "Stärke unbekannt"} · Ankunft ${fmtTime(t.arriveAtMs)} (in ${fmtDuration(Math.max(0, t.arriveAtMs - now))})`}
          </div>
        );
      })}
    </div>
  );
}
