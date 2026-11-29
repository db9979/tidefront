// Reiter „Verträge“: Angebote der KI-Spieler (Reederei Albers, Bastion Falkenberg, Kapitän Rotbart …) mit Kontingent,
// Laufzeit, Menge, Preis im Vergleich zur Börse, Anzahlung bzw. Pfand und Fälligkeit; Rotbart liefert per Konvoi.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { trpc, trpcClient, type BaseData } from "../../lib/trpc.ts";
import { useCommand } from "../../lib/command.ts";
import { errorText, fmtNum, label } from "../../lib/names.ts";
import { fmtDuration, useNow } from "../../lib/time.ts";
import { Button, Card, ErrorLine } from "../../ui.tsx";
import { Icon } from "../../icons.tsx";
import { EscortPicker } from "../Naval.tsx";
import { ContractEscortAdvice } from "../EscortAdvice.tsx"; // See: Empfohlenes Geleit je Frachtwert
import { when } from "./calc.ts";
import { contractsInvalidate, kr, type ContractsData } from "./Contracts.tsx";
import { KiAnsehen } from "../politik/KiAnsehen.tsx"; // Weltpolitik: Ansehen je KI-Spieler
import { EffectHint } from "../politik/EffectHint.tsx";

type Ki = ContractsData["kis"][number];
type Offer = Ki["offers"][number];
type Res = { ok: boolean; code?: string };

/** Kurzbeschreibung je Spielweise; einen Rabatt nennt sie nur, wenn das Angebot wirklich einen hat (ki.bonus ≠ 0). */
function character(k: Ki): string {
  const pts = Math.round(Math.abs(k.bonus ?? 0) * 1000) / 10;
  const rabatt = pts > 0 ? `${String(pts).replace(".", ",")} ${pts === 1 ? "Prozentpunkt" : "Prozentpunkte"}` : "";
  const days = k.days.length > 0 ? (k.days.length === 1 ? `nur ${k.days[0]} ${k.days[0] === 1 ? "Tag" : "Tage"}` : `nur ${k.days[0]}–${k.days[k.days.length - 1]} Tage`) : "";
  switch (k.profile) {
    case "haendler": return `Vollsortiment, auch Abos${rabatt ? `, ${rabatt} günstiger` : ""}.`;
    case "festung": return `Kauft Rüstungsgüter (Stahl, Elektronik)${rabatt ? ` – Abschlag um ${rabatt} kleiner` : ""}.`;
    case "freibeuter": return `Verkauft Prisen (Treibstoff, Elektronik)${rabatt ? ` ${rabatt} billiger` : ""}${days ? `, ${days}` : ""}.`;
    default: return "";
  }
}

export function KiOffers({ base, data }: { base: BaseData; data: ContractsData }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card title={<><Icon id="transport" size={18} /> Angebote der KI-Spieler</>}>
      <EffectHint keys={["kiBonus", "contractFee"]} className="mb-2" />
      {data.kis.length === 0 ? (
        <p className="text-sm text-ink2">In dieser Runde gibt es keine KI-Spieler – also keine KI-Verträge. Verträge mit Spielern sind trotzdem möglich.</p>
      ) : data.kis.map((k) => (
        <section key={k.id} className="mb-3 last:mb-0 rounded-lg border border-rule p-2" aria-label={k.name}>
          <div className="flex items-baseline gap-2">
            <strong className="font-serif text-[16px]">{k.name}</strong>
            <span className="text-[11px] text-ink2 uppercase font-display">{k.profileText}</span>
          </div>
          <p className="text-xs text-ink2">{character(k)}</p>
          <KiAnsehen kiId={k.id} name={k.name} />
          {/* v1.38 (Welle 5, „Verträge verdichten“): je Richtung eine Zeile mit Ressourcen-Knöpfen statt einer Zeile je Angebot. */}
          {(["buy", "sell"] as const).map((side) => {
            const offers = k.offers.filter((o) => o.side === side);
            if (offers.length === 0) return null;
            return (
              <div key={side} className="flex flex-wrap items-center gap-1.5 mt-1.5" role="group" aria-label={`${k.name}: ${side === "buy" ? "Du kaufst" : "Du lieferst"}`}>
                <span className="text-[11px] font-display uppercase text-ink2 w-[74px] shrink-0">{side === "buy" ? "Du kaufst" : "Du lieferst"}</span>
                {offers.map((o) => {
                  const id = `${k.id}-${o.side}-${o.resource}`;
                  const what = `${side === "buy" ? "Du kaufst" : "Du lieferst"} ${label(o.resource)}`;
                  const off = o.quota < data.cfg.minQty || !base.market.unlocked;
                  return (
                    <button key={id} type="button" aria-label={what} aria-expanded={open === id} disabled={off}
                      title={o.quota > 0 ? `Kontingent bis ${fmtNum(o.quota)}` : "Kontingent erschöpft"}
                      onClick={() => setOpen(open === id ? null : id)}
                      className={`tap inline-flex items-center gap-1 rounded-md px-2 text-sm disabled:opacity-40 ${open === id ? "bg-accent text-on-accent" : "border border-ink/50"}`}>
                      <Icon id={o.resource} size={16} /> {label(o.resource)}
                    </button>
                  );
                })}
              </div>
            );
          })}
          {k.offers.map((o) => {
            const id = `${k.id}-${o.side}-${o.resource}`;
            return open === id ? (
              <div key={id}>
                <p className="text-xs text-ink2 mt-2">{o.side === "buy" ? "Du kaufst" : "Du lieferst"} {label(o.resource)} · Kontingent {o.quota > 0 ? `bis ${fmtNum(o.quota)}` : "erschöpft"}</p>
                <DealForm base={base} ki={k} offer={o} minQty={data.cfg.minQty} />
              </div>
            ) : null;
          })}
        </section>
      ))}
    </Card>
  );
}

function DealForm({ base, ki, offer, minQty }: { base: BaseData; ki: Ki; offer: Offer; minQty: number }) {
  const now = useNow(30000);
  const [qtyText, setQtyText] = useState(String(Math.min(offer.quota, Math.max(minQty, 1000))));
  const [abo, setAbo] = useState(false);
  const daysList = abo ? ki.aboDays : ki.days;
  const [daysPick, setDays] = useState<number | null>(null);
  const days = daysPick !== null && daysList.includes(daysPick) ? daysPick : daysList[0] ?? null;
  const [escort, setEscort] = useState<Record<string, number>>({});
  const [done, setDone] = useState<string | null>(null);
  const qty = Math.floor(Number(qtyText) || 0);
  const input = { kiId: ki.id, side: offer.side, resource: offer.resource, qty, days: days ?? 1, abo };
  const quote = useQuery({ ...trpc.contracts.quote.queryOptions(input), enabled: qty >= minQty && days !== null, refetchInterval: 30000 });
  const sign = useCommand((i: typeof input & { key: string; expectedPrice: number; escort?: Record<string, number> }) => trpcClient.contracts.signKi.mutate(i) as Promise<Res>, contractsInvalidate);
  const q = quote.data && quote.data.ok ? quote.data : null;
  const buy = offer.side === "buy";
  return (
    <div className="mt-2 rounded-lg bg-inset border border-rule p-2" role="group" aria-label={`Vertrag ${ki.name} ${label(offer.resource)}`}>
      {days === null ? (
        <p className="text-sm text-ink2">Keine Laufzeit mehr möglich: Fälligkeit spätestens 24 Stunden vor Saisonende.</p>
      ) : <>
        <div className="grid grid-cols-[auto_1fr] gap-2 items-center text-sm">
          <label htmlFor={`qty-${ki.id}`} className="text-[11px] font-display uppercase text-ink2">{abo ? "Menge je Tag" : "Menge"}</label>
          <input id={`qty-${ki.id}`} aria-label="Vertragsmenge" inputMode="numeric" className="h-11 rounded-lg field px-2 mono text-right"
            value={qtyText} onChange={(e) => setQtyText(e.target.value.replace(/\D/g, ""))} />
          <span className="text-[11px] font-display uppercase text-ink2 col-span-2 -mb-1">{abo ? "Tage" : "Laufzeit"}</span>
          <div className="col-span-2 flex flex-nowrap gap-1 min-w-0" role="radiogroup" aria-label="Laufzeit" data-testid="contract-days">
            {daysList.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={d === days} onClick={() => setDays(d)}
                className={`tap flex-1 min-w-0 rounded-md px-1 text-[14px] whitespace-nowrap ${d === days ? "bg-accent text-on-accent" : "border border-ink/50"}`}>{d} {d === 1 ? "Tag" : "Tage"}</button>
            ))}
          </div>
        </div>
        {ki.aboDays.length > 0 && (
          <label className="flex items-center gap-2 text-sm mt-2">
            <input type="checkbox" checked={abo} onChange={(e) => setAbo(e.target.checked)} /> Abo: täglich liefern, erste Tranche nach 24 h
          </label>
        )}
        {qty > 0 && qty < minQty && <p className="text-xs text-messing mt-1">Mindestens {fmtNum(minQty)} je Vertrag bzw. Tranche.</p>}
        {quote.data && !quote.data.ok && <ErrorLine text={errorText(quote.data.code)} code={quote.data.code} />}
        {q && <Quote q={q} buy={buy} abo={abo} now={now} />}
        {q && !q.fits && <p className="text-xs text-siegel mt-1">{q.fundsLimited
          ? (q.quota > 0 ? `${ki.name} hat gerade nur Taler für bis ${fmtNum(q.quota)} Einheiten.` : `${ki.name} hat gerade keine Taler für diesen Kauf – später erneut versuchen oder an einen anderen Partner liefern.`)
          : (q.quota > 0 ? `Das Kontingent reicht dafür nicht (bis ${fmtNum(q.quota)}).` : "Das Kontingent ist gerade erschöpft.")}</p>}
        {q && q.delivery === "konvoi" && (buy ? <>
          <p className="text-xs text-ink2 mt-1" data-testid="contract-delivery">
            Lieferung per Konvoi ({fmtDuration(q.travelMs)}) – das Kartell fängt gelegentlich ab, Kriegsgegner gezielt. Den Verlust trägst du; Geleitschutz möglich.
          </p>
          <EscortPicker base={base} value={escort} onChange={setEscort} hint="Die Schiffe laufen bei Abfahrt des Konvois aus, wenn sie dann im Hafen sind (Treibstoff, ein Missionsplatz)." />
          <ContractEscortAdvice base={base} resource={offer.resource} qty={qty} travelMs={q.travelMs} route={q.route} escort={escort} onApply={setEscort} />
        </> : (
          <p className="text-xs text-ink2 mt-1" data-testid="contract-delivery">
            Die Ware bleibt bis zur Abfahrt des Konvois ({when(q.departsAtMs, now)} Uhr) in deinem Hafen. Ein Verlust unterwegs geht zulasten des Käufers.
          </p>
        ))}
        {done && <p className="text-moos text-sm mt-1 font-semibold" role="status">{done}</p>}
        <div className="flex justify-end mt-2">
          <Button disabled={!q || !q.fits || sign.busy || q.halted} onClick={async () => {
            if (!q) return;
            setDone(null);
            const e = Object.fromEntries(Object.entries(escort).filter(([, n]) => n > 0));
            const r = await sign.run({ ...input, expectedPrice: q.avgPrice, ...(Object.keys(e).length > 0 ? { escort: e } : {}) });
            if (r?.ok) setDone("Vertrag abgeschlossen – siehe „Meine Verträge“.");
          }}>Vertrag abschließen</Button>
        </div>
        <ErrorLine text={sign.error} code={sign.code} />
      </>}
    </div>
  );
}

type QuoteData = Extract<Awaited<ReturnType<typeof trpcClient.contracts.quote.query>>, { ok: true }>;

/** Vorschau eines KI-Vertrags: Preis je Einheit im Vergleich zur Börse, Beträge, Sicherheit, Abfahrt und Ankunft. */
function Quote({ q, buy, abo, now }: { q: QuoteData; buy: boolean; abo: boolean; now: number }) {
  const ref = q.instantPrice;
  const diff = ref && ref > 0 ? (q.avgPrice / ref - 1) * 100 : null;
  const vs = diff === null ? "" : Math.abs(diff) < 0.05 ? "wie an der Börse" : `${fmtNum(Math.abs(diff), 1)} % ${diff > 0 ? "über" : "unter"} Börse`;
  const fee = q.feeCredits ?? 0;
  const gross = buy ? q.totalCredits - fee : q.totalCredits + fee;
  const many = q.tranches.length > 1;
  const Row = ({ k, v, strong = false }: { k: string; v: string; strong?: boolean }) => (
    <><dt className="text-ink2">{k}</dt><dd className={`mono text-right ${strong ? "font-semibold" : ""}`}>{v}</dd></>
  );
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm mt-2" data-testid="contract-quote">
        <dt className="text-ink2">Preis je Einheit{abo ? " (Durchschnitt)" : ""}</dt>
        <dd className="mono text-right">{fmtNum(q.avgPrice, 3)}{vs && <span className="block text-[12px] text-ink2 font-sans" data-testid="contract-vs">{vs}</span>}</dd>
        <Row k="an der Börse jetzt" v={q.instantPrice !== null ? fmtNum(q.instantPrice, 3) : "–"} />
        {buy ? <>
          <Row k="Preis" v={kr(gross)} />
          <Row k="Gebühr" v={`+ ${kr(fee)}`} />
          <Row k="Gesamt" v={kr(q.totalCredits)} strong />
        </> : <>
          <Row k="Erlös brutto" v={kr(gross)} />
          <Row k="Gebühr" v={`− ${kr(fee)}`} />
          <Row k="Erlös netto" v={kr(q.totalCredits)} strong />
        </>}
        <Row k={buy ? "Anzahlung jetzt" : "Pfand jetzt"} v={kr(q.securityCredits)} />
        <dt className="text-ink2">Abfahrt</dt><dd className="text-right">{many ? `${q.tranches.length} Tranchen, erste ` : ""}{when(q.departsAtMs, now)} Uhr</dd>
        <dt className="text-ink2">Ankunft</dt><dd className="text-right">{when(q.arrivesAtMs, now)} Uhr</dd>
      </dl>
      <p className="text-xs text-ink2 mt-1" data-testid="contract-security">
        {buy
          ? "Die Anzahlung wird auf den Preis angerechnet; der Rest wird bei der Abfahrt des Konvois abgebucht. Zahlst du ihn nicht, verfällt sie anteilig."
          : "Das Pfand bekommst du bei Lieferung zurück; es verfällt anteilig, wenn du nicht lieferst. Taler gibt es bei der Abfahrt des Konvois."}
      </p>
    </>
  );
}
