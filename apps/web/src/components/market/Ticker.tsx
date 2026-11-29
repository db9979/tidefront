// Tickerband (Hafenpapier): Kurszeile auf Papier, Kursrichtung per Pfeil (steigend Grün, fallend Warnorange). Bei prefers-reduced-motion steht es still (styles.css).
import { fmtNum, label } from "../../lib/names.ts";
import { Icon } from "../../icons.tsx";
import { changePct, refPct, signed, trend, DAY, type MarketRes } from "./calc.ts";

export function Ticker({ resources, nowMs, halfLife, bar = false }: { resources: MarketRes[]; nowMs: number; halfLife: number; bar?: boolean }) {
  const items = resources.map((r) => {
    const hasDay = r.history.length > 0;
    const pct = hasDay ? changePct(r, nowMs, DAY, halfLife) : refPct(r);
    return { r, pct, basis: hasDay ? "24 h" : "Richtwert", halted: r.haltedUntilMs > nowMs };
  });
  const summary = items.map((i) => `${label(i.r.id)} ${fmtNum(i.r.price, 2)} Taler, ${trend(i.pct).word} ${signed(i.pct)} gegen ${i.basis}${i.halted ? ", Handelspause" : ""}`).join("; ");
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0" aria-hidden={hidden || undefined}>
      {items.map(({ r, pct, basis, halted }) => {
        const t = trend(pct);
        return (
          <li key={r.id} className="flex items-center gap-1.5 px-3.5 h-10 border-r border-rule whitespace-nowrap text-[13px] font-medium">
            <Icon id={r.id} size={18} />
            <span>{label(r.id)}</span>
            <span className="mono font-semibold">{fmtNum(r.price, 2)}</span>
            <span className={`mono ${t.tone === "up" ? "ticker-up" : t.tone === "down" ? "ticker-down" : "text-ink2"}`}>{t.arrow} {signed(pct)}</span>
            <span className="text-[11px] text-ink2">{basis}</span>
            {halted && <span className="font-display font-bold text-[11px] uppercase border border-siegel text-siegel px-1">Pause</span>}
          </li>
        );
      })}
    </ul>
  );
  return (
    <section className={`ticker overflow-hidden ticker-scroll flex items-stretch ${bar ? "border-y border-rule" : "mb-3 border-y border-ink"}`} aria-label="Kurszeile">
      <span aria-hidden="true" className="tf-label shrink-0 self-center pl-4 pr-3 py-1 bg-paper relative z-[1]">Börse</span>
      <p className="sr-only">{summary}</p>
      <div className="ticker-track" aria-hidden="true">
        {row(true)}
        {row(true)}
      </div>
    </section>
  );
}
