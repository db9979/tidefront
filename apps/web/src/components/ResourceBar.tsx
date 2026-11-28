import type { BaseData } from "../lib/trpc.ts";
import { fmtNum, label } from "../lib/names.ts";
import { RES_ORDER, liveAmount } from "../lib/live.res.ts";
import { useState, type ReactNode } from "react";
import { useNow } from "../lib/time.ts";
import { liveStoredAt } from "../lib/live-base.ts";
import { Icon } from "../icons.tsx";
import { ResourceSheet } from "./ResourceSheet.tsx";
import { HarborSwitcher } from "./HarborSwitcher.tsx";
import { MenuSheet, type MenuItem } from "./MenuSheet.tsx";
import { CatchUpStrip } from "./CatchUp.tsx";
export type { MenuItem } from "./MenuSheet.tsx";

function short(n: number): string {
  if (n >= 100000) return `${fmtNum(n / 1000)}k`;
  if (n >= 10000) return `${fmtNum(n / 1000, 1)}k`;
  return fmtNum(n);
}

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
/** Kurznamen der Kopfleiste am Handy (Entwurf S5Lage). */
const SHORT: Record<string, string> = { stahl: "Stahl", treibstoff: "Treibst.", elektronik: "Elektr.", proviant: "Proviant" };
/** Lagerfüllstand ab dem der Balken orange wird (Entwurf: ~85 %). */
const WARN_FILL = 0.85;
/** Füllstandsbalken: Messing, ab 85 % Warnorange, sinkender Proviant rot. */
function fillTone(fill: number, r: string, rate: number): string {
  return fill >= WARN_FILL ? "bg-[var(--tf-head-warn)]" : r === "proviant" && rate < 0 ? "bg-siegel" : "bg-brass";
}

/**
 * Stromfeld: groß die Bilanz Angebot − Bedarf (grün +, rot −), darunter der Speicher-Füllstand (Prozent und Balken
 * wie die Lagerbalken), roter Punkt, wenn laut Vorhersage (base.grid.warning) Mangel droht oder schon herrscht.
 * Ausgeglichen (Kraftwerk regelt nach, Bilanz 0) steht „gedeckt“; ohne Speicher zeigt die zweite Zeile die
 * Kraftwerk-Auslastung statt eines Strichs.
 */
function PowerField({ base, now, onOpen }: { base: BaseData; now: number; onOpen: () => void }) {
  const g = base.grid;
  const bal = Math.round(sum(g.now.supply) - sum(g.now.demand));
  const fill = g.now.capacity > 0 ? Math.min(1, liveStoredAt(base, now) / g.now.capacity) : 0; // Speicher live
  const warn = g.warning;
  const sign = bal > 0 ? "+" : bal < 0 ? "−" : "±";
  const demand = Math.round(sum(g.now.demand));
  const covered = bal === 0 && demand > 0;
  const plant = g.now.supply.kraftwerk > 0 || g.now.throttle < 1;
  const load = Math.round(g.now.throttle * 100);
  // UI-09: kurz genug für die Spalte (vorher „KW 41…“ abgeschnitten) – Kraftwerk als Symbol statt „KW“.
  const second = g.now.capacity > 0 ? `${Math.round(fill * 100)} %` : plant ? <><Icon id="kraftwerk" size={11} className="shrink-0 inline -mt-px mr-px" />{load} %</> : demand > 0 ? `Last ${short(demand)}` : "–";
  const desc = covered ? `gedeckt (Bedarf ${fmtNum(demand)})` : `Bilanz ${sign}${fmtNum(Math.abs(bal))}`;
  const store = g.now.capacity > 0 ? `Speicher ${Math.round(fill * 100)} %` : plant ? `Kraftwerk zu ${load} % ausgelastet` : "kein Speicher";
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="strom-feld"
      className="relative shrink-0 min-w-[58px] flex flex-col justify-center text-left pl-1.5 border-l border-rule"
      aria-label={`Strom: ${desc}, ${store}${warn ? ", Mangel droht" : ""} – Versorgung öffnen`}
      title={`${desc} · ${store}`}
    >
      <div className={`text-[13.5px] leading-tight font-semibold truncate flex items-center ${covered ? "font-sans text-[12px]" : "mono"} ${bal < 0 ? "text-siegel" : "text-moos"}`}>
        <Icon id="strom" size={12} className="shrink-0 -ml-0.5" />{covered ? <span aria-hidden="true">✓</span> : `${sign}${short(Math.abs(bal))}`}
      </div>
      <div className="text-[11px] leading-tight mono text-ink2 whitespace-nowrap flex items-center">{second}</div>
      <div className="h-[3px] mt-[3px] bg-track overflow-hidden" aria-hidden="true">
        <div className="h-full bg-moos" style={{ width: `${fill * 100}%` }} />
      </div>
      {warn && <span className="absolute top-0 right-0 w-[7px] h-[7px] rounded-full bg-siegel border border-paper" data-testid="strom-warnung" title={warn.text} />}
    </button>
  );
}

/**
 * Kopfleiste (Seekarte 2.0: dunkler Streifen in beiden Modi, .tf-head): Hafenwahl (ab zwei Häfen), vier Ressourcen
 * (Name, Bestand, Rate, Füllstandsbalken – Messing, ab 85 % orange), Stromfeld und Menü.
 * Desktop (UX-0.43 X-2, Entwurf S5Desktop): Schriftzug, Rohstoffe größer mit Namen und Rate in einer Zeile,
 * rechts extra (Rang-Chip) und Menü.
 */
export function ResourceBar({ base, asOf, onMenu, onSwitchBase, onPlanFounding, onPower, desktop = false, extra }: { base: BaseData; asOf: number; onMenu: (item: MenuItem) => void; onSwitchBase: (id: number) => void; onPlanFounding: () => void; onPower: () => void; desktop?: boolean; extra?: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const now = useNow(); // gemeinsame Uhr: Bestände sekündlich hochgerechnet
  return (
    <header className="tf-head sticky top-0 z-30">{/* Abstand zur Statusleiste: #root (styles.css) */}
      <HarborSwitcher base={base} now={now} onSwitch={onSwitchBase} onPlanFounding={onPlanFounding} />
      <div className={desktop ? "flex flex-wrap items-stretch gap-x-4 gap-y-2 pl-5 pr-3 py-2.5" : "flex items-stretch gap-2 pl-3 pr-2 py-2"}>
        {desktop && <div className="hidden min-[1400px]:block self-center shrink-0 font-serif font-bold text-[20px] tracking-[0.08em]" aria-hidden="true">TIDEFRONT</div>}
        {desktop && <div className="flex items-stretch gap-4 xl:gap-5" role="group" aria-label="Rohstoffe">{RES_ORDER.map((r) => {
          const v = liveAmount(base, asOf, now, r);
          const rate = base.rates[r] ?? 0;
          const fill = Math.min(1, v / base.capacity);
          const warn = fill >= WARN_FILL;
          return (
            <button type="button" key={r} onClick={() => setOpen(r)} data-testid={`res-${r}`} className="tap w-[118px] xl:w-[136px] flex flex-col justify-center text-left mono" aria-label={`${label(r)} ${fmtNum(v)}, ${fmtNum(rate)} pro Stunde, Lager zu ${Math.round(fill * 100)} % – Details`}>
              <div className="flex justify-between gap-1 text-[11px] leading-tight text-ink2"><span className="truncate">{label(r)}</span><span className={rate < 0 ? "text-siegel" : "text-moos"}>{rate >= 0 ? "+" : ""}{short(rate)}/h</span></div>
              <div className={`text-[18px] leading-tight ${warn ? "text-messing" : ""}`}>{short(v)}</div>
              <div className="h-[4px] mt-1 bg-track overflow-hidden" aria-hidden="true">
                <div className={`h-full ${fillTone(fill, r, rate)}`} style={{ width: `${fill * 100}%` }} />
              </div>
            </button>
          );
        })}</div>}
        {!desktop && RES_ORDER.map((r) => {
          const v = liveAmount(base, asOf, now, r);
          const rate = base.rates[r] ?? 0;
          const fill = Math.min(1, v / base.capacity);
          const full = fill >= 0.999;
          return (
            <button type="button" key={r} onClick={() => setOpen(r)} className="flex-1 min-w-0 flex flex-col justify-center text-left mono" aria-label={`${label(r)} ${fmtNum(v)}, ${fmtNum(rate)} pro Stunde – Details`}>
              <div className="text-[10.5px] leading-tight text-ink2 truncate font-sans">{SHORT[r] ?? label(r)}</div>
              <div className={`text-[14px] leading-tight truncate ${full ? "text-messing" : ""}`}>{short(v)}</div>
              <div className={`text-[10.5px] leading-tight ${rate < 0 ? "text-siegel" : "text-moos"}`}>
                {rate >= 0 ? "+" : ""}{short(rate)}/h
              </div>
              <div className="h-[3px] mt-[3px] bg-track overflow-hidden" aria-hidden="true">
                <div className={`h-full ${fillTone(fill, r, rate)}`} style={{ width: `${fill * 100}%` }} />
              </div>
            </button>
          );
        })}
        <PowerField base={base} now={now} onOpen={onPower} />
        {desktop && <div className="flex-1" />}
        {extra}
        <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-expanded={menu}
          className="tap shrink-0 self-center h-11 rounded-2xl border border-ink2 text-ink flex flex-col items-center justify-center gap-[3px] px-1">
          <span aria-hidden className="flex flex-col gap-[3px] w-4">{[0, 1, 2].map((i) => <span key={i} className="block h-[2px] bg-ink rounded-full" />)}</span>
          <span className="text-[11px] leading-none font-display tracking-[0.04em]">Menü</span>
        </button>
      </div>
      <CatchUpStrip base={base} />{/* Aufholhilfe: Baugutschrift */}
      {open && <ResourceSheet base={base} res={open} amount={liveAmount(base, asOf, now, open)} onClose={() => setOpen(null)} />}
      <MenuSheet open={menu} onClose={() => setMenu(false)} onPick={(i) => { setMenu(false); onMenu(i); }} />
    </header>
  );
}
