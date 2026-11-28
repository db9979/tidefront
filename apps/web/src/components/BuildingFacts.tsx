// Gebäudeblatt „Seekarte 2.0“ (Entwurf S5Gebaeude): zwei Kennzahl-Kacheln „Jetzt“ / „Stufe n“ mit großer erster
// Zeile (Zuwachs „(+9)“ grün) und leisen Folgezeilen, darunter die Kostenkachel mit Balken „alles vorhanden“.
// Nur Darstellung – Werte kommen aus lib/info.ts (buildingEffect) und dem Kostenaufteiler (Aufholhilfe).
import type { ReactNode } from "react";
import { fmtNum, label } from "../lib/names.ts";

/** Erste Zeile groß; ein Zuwachs „(+n)“ am Ende wird abgesetzt und grün gezeigt. */
function Lines({ text, good, name }: { text: string | null; good?: boolean; name: string }) {
  if (!text) return <div className="tf-figure">–</div>;
  const [line, ...rest] = text.split("\n");
  // Gebäudename steht schon im Titel: „Raffinerie +60 Treibstoff/h“ → „+60 Treibstoff/h“.
  const first = line.startsWith(`${name} `) ? line.slice(name.length + 1) : line;
  const m = first.match(/^(.*?)\s*(\([+−-][^)]*\))$/);
  const main = m ? m[1] : first;
  // „+69 Treibstoff/h“ → groß „+69/h“, der Rohstoff klein darunter: bricht auch bei 390 px nicht um.
  const rate = main.match(/^([+−-]?[\d.,]+)\s+(\p{L}+)\/h$/u);
  const gain = m && <span className={`text-[13px] ml-1 whitespace-nowrap ${good ? "text-moos" : "text-ink2"}`}>{m[2]}</span>;
  return (
    <>
      {rate ? (
        <>
          <div className="mono text-[17px] leading-snug mt-1 whitespace-nowrap" data-testid="effect-rate">{rate[1]}/h{gain}</div>
          <div className="text-[12px] text-ink2 leading-tight">{rate[2]}</div>
        </>
      ) : (
        <div className="mono text-[17px] leading-snug mt-1 break-words">{main}{gain}</div>
      )}
      {rest.map((l) => <div key={l} className="text-[12px] text-ink2 mt-0.5">{l}</div>)}
    </>
  );
}

export function EffectCards({ now, next, target, maxed, name }: { now: string | null; next: string | null; target: number; maxed: boolean; name: string }) {
  return (
    <div className="grid grid-cols-2 gap-2 mb-3" data-testid="building-effects">
      <div className="rounded-2xl border border-rule bg-paper p-2.5 min-w-0">
        <div className="tf-label">Jetzt</div>
        <Lines text={now} name={name} />
      </div>
      {maxed ? (
        <div className="rounded-2xl border border-brass bg-paper p-2.5 min-w-0">
          <div className="tf-label">Höchststufe</div>
          <div className="mono text-[17px] mt-1">Voll ausgebaut</div>
        </div>
      ) : (
        <div className="rounded-2xl border border-moos-line bg-moos-bg p-2.5 min-w-0">
          <div className="tf-label !text-moos">Stufe {target}</div>
          <Lines text={next} good name={name} />
        </div>
      )}
    </div>
  );
}

/** Anteil des Bezahlbaren (0…1, kleinster Anteil über alle Rohstoffe) und was fehlt. */
export function costCoverage(cost: Record<string, number> | null, have: Record<string, number>): { share: number; missing: [string, number][] } {
  const parts = Object.entries(cost ?? {}).filter(([, v]) => v > 0);
  if (parts.length === 0) return { share: 1, missing: [] };
  const share = Math.min(...parts.map(([r, v]) => Math.min(1, (have[r] ?? 0) / v)));
  const missing = parts.filter(([r, v]) => (have[r] ?? 0) < v).map(([r, v]) => [r, Math.ceil(v - (have[r] ?? 0))] as [string, number]);
  return { share, missing };
}

/** Kostenkachel: Rohstoffe (children), Balken bis „alles vorhanden“, Zeile mit Status und Bauzeit. */
export function CostBox({ cost, have, time, children }: { cost: Record<string, number> | null; have: Record<string, number>; time: ReactNode; children: ReactNode }) {
  const { share, missing } = costCoverage(cost, have);
  const all = missing.length === 0;
  return (
    <div className="rounded-2xl border border-rule p-2.5 mb-3 flex flex-col gap-2" data-testid="building-cost">
      <div className="tf-label">Kosten Ausbau</div>
      {children}
      <div className="h-[6px] tf-track" aria-hidden="true">
        <div className={`h-full rounded-[3px] ${all ? "bg-moos" : "bg-brass"}`} style={{ width: `${share * 100}%` }} />
      </div>
      <div className="text-[12px] text-ink2 flex flex-wrap items-center gap-x-1.5">
        <span className={all ? "text-moos font-semibold" : ""}>{all ? "Alles vorhanden" : `Fehlt: ${missing.map(([r, n]) => `${fmtNum(n)} ${label(r)}`).join(", ")}`}</span>
        {time}
      </div>
    </div>
  );
}
