// Handbuch-Kapitel „Lieferverträge“ (v1.31). Zahlen aus balance.market.contracts (sonst Planwerte).
import type { ReactNode } from "react";
import type { Balance } from "../lib/trpc.ts";
import { fmtNum } from "../lib/names.ts";

function P({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-200 mb-2 leading-relaxed">{children}</p>;
}

/** Prozentwert mit deutschem Komma („2,5“), ohne Zeichen. */
const pct = (x: number | undefined, d: number) => fmtNum(Math.round((x ?? d) * 1000) / 10, 1).replace(/,0$/, "");
/** „2 Prozentpunkte“ aus 0,02. */
const points = (x: number) => { const p = Math.round(x * 1000) / 10; return `${fmtNum(p, 1).replace(/,0$/, "")} ${p === 1 ? "Prozentpunkt" : "Prozentpunkte"}`; };

export function ContractsChapter({ b }: { b: Balance | undefined }) {
  const c = b?.market.contracts;
  const convoy = (c as { convoyHours?: number } | undefined)?.convoyHours ?? 4;
  const prof = c?.ki.profiles;
  const bonusText = (x: number | undefined) => (x ? points(x) : "");
  const festung = bonusText(prof?.festung?.bonus);
  const freibeuter = bonusText(prof?.freibeuter?.bonus);
  const raidBlock = (b as { politik?: { ansehen: { raidBlockHours: number } } } | undefined)?.politik?.ansehen.raidBlockHours ?? c?.ki.attackBlockHours ?? 24;
  return (
    <>
      <P>Unter Börse → <strong>Verträge</strong> machst du heute einen Preis fest und bekommst bzw. lieferst die Ware später – nach 1 bis 7 Tagen oder als <strong>Abo</strong> täglich. Bei ruhigem Kurs kostet ein kurzer Vertrag etwa so viel wie ein Sofortkauf; spekulieren lässt sich damit nicht.</P>
      <P><strong>Preis:</strong> Kaufst du, gilt der höhere von Kurs jetzt und erwartetem Kurs bei Fälligkeit (der Kurs kehrt zum Richtwert zurück; angekündigte Nachrichten wie das Saisonende sind eingerechnet), dazu ein Aufschlag von {pct(c?.baseFee, 0.025)} % plus {pct(c?.perDay, 0.005)} % je Tag Laufzeit plus einem Mengenteil (so viel, wie ein gleich großer Sofortkauf den Kurs bewegen würde). Lieferst du, gilt der niedrigere der beiden mit demselben Abschlag. Die {pct(c?.baseFee, 0.025)} % sind die Gebühr für den Gebührentopf; die Vorschau zeigt Preis, Gebühr und Gesamtbetrag bzw. Erlös brutto und netto. Während einer Handelspause gibt es keine neuen Verträge über die Ressource.</P>
      <P><strong>Lieferung:</strong> Jede Vertragslieferung fährt als <strong>Konvoi</strong> über die Seewege vom Hafen des Verkäufers – immer genau {fmtNum(convoy)} Stunden, egal wie weit. Er läuft {fmtNum(convoy)} Stunden vor der Fälligkeit aus und kommt zur Fälligkeit an. Bis zur Abfahrt bleibt die Ware im Hafen des Verkäufers; bei der Abfahrt werden der Rest des Preises, die Ware und das Tageslimit gebucht. Unterwegs können das Kartell (seltener als bei Handelskonvois) und Kriegsgegner den Konvoi abfangen; den Verlust trägt der Käufer, der dafür Geleitschutz mitschicken kann.</P>
      <P><strong>Sicherheit:</strong> {pct(c?.depositShare, 0.25)} % des Vertragswerts gehen sofort in Treuhand – als Anzahlung (Kauf, wird auf den Preis angerechnet) oder Pfand (Lieferung, kommt bei Lieferung zurück). Reicht bei der Abfahrt das Geld oder die Ware nicht, gibt es {c?.graceHours ?? 12} Stunden Nachfrist; danach wird anteilig erfüllt, und für den nicht erfüllten Teil verfallen {pct(c?.penaltyShare, 0.25)} % seines Werts. Kündigen kostet ebenso {pct(c?.penaltyShare, 0.25)} % des gekündigten Teils (der Knopf nennt die genaue Summe). {c?.remindHours ?? 6} Stunden vor der Abfahrt erinnert dich eine Nachricht, wenn Taler oder Ware fehlen; auch Nachfrist und Lieferung werden gemeldet (Push „Lieferung“).</P>
      <P><strong>KI-Spieler als Partner:</strong> Die Ware kommt aus ihren echten Lagern. Eine KI verkauft erst ab {pct(c?.ki.sellFromFill, 0.4)} % Lagerfüllung und kauft nur bis {pct(c?.ki.buyToFill, 0.6)} %; ihr Kontingent ist {pct(c?.ki.quotaShare, 0.25)} % des Bestands bzw. freien Platzes, und jeder Mensch bekommt höchstens ein Drittel davon.</P>
      <ul className="text-sm list-disc pl-5 space-y-1 mb-2 text-slate-200">
        <li><strong>Reederei Albers</strong> (Händler): handelt alles, auch Abos.</li>
        <li><strong>Bastion Falkenberg</strong> (Festung): kauft Stahl und Elektronik{festung ? ` – der Abschlag ist um ${festung} kleiner` : ""}.</li>
        <li><strong>Kapitän Rotbart</strong> (Freibeuter): verkauft Treibstoff und Elektronik{freibeuter ? ` ${freibeuter} billiger` : ""}, nur für 1 bis 2 Tage und höchstens {fmtNum(prof?.freibeuter?.maxQty ?? 2000)} je Vertrag.</li>
      </ul>
      <P>Wer eine Reederei oder Bastion überfällt, bekommt dort {raidBlock} Stunden lang keinen Vertrag; Aufschlag und Kontingent richten sich nach deinem Ansehen bei ihr (Kapitel Weltpolitik).</P>
      <P><strong>Verträge mit Spielern:</strong> Biete einen Vertrag an alle oder an einen bestimmten Spieler an. Der Preis muss innerhalb von ±{pct(c?.player.band, 0.2)} % um Kurs und erwarteten Kurs liegen; {pct(c?.baseFee, 0.025)} % des Preises zahlt der Verkäufer als Gebühr, und alle Strafen gehen in den Gebührentopf, nie an den Partner. Ein Angebot gilt höchstens {c?.player.offerHours ?? 24} Stunden und endet spätestens eine Stunde vor der Abfahrt des Konvois, also {(c as { convoyHours?: number } | undefined)?.convoyHours ?? 4} + 1 Stunden vor der Fälligkeit (bei 1 Tag Laufzeit nach {24 - ((c as { convoyHours?: number } | undefined)?.convoyHours ?? 4) - 1} Stunden); die Vorschau nennt die genaue Zeit. Je Spielerpaar höchstens {fmtNum(c?.player.pairWeekValue ?? 20000)} Taler Börsenwert in 7 Tagen. Verbundene Spieler (Allianz, Pakt, Handel in den letzten 7 Tagen) dürfen Verträge schließen, diese zählen dann aber nicht für Erfolge und Tagesbefehle – und jede Lieferung verbindet das Paar selbst für 7 Tage (kein Kopfgeld). Öffentliche Angebote nimmt auch ein KI-Händler an, wenn sie für ihn deutlich günstig sind.</P>
      <P><strong>Grenzen:</strong> höchstens {c?.maxOpen ?? 5} offene Verträge (ein Abo zählt als einer) und {c?.perHour ?? 3} Abschlüsse je Stunde, ab {fmtNum(c?.minQty ?? 500)} Stück. Vertragslieferungen einer Ressource dürfen in keinem 24-Stunden-Fenster mehr als {pct(c?.limitShare, 0.5)} % deines Tageslimits ausmachen; sie zählen bei der Abfahrt ins Tageslimit und sind an der Börse schon vorher als „für Verträge vorgemerkt“ abgezogen. Offene Restzahlungen müssen in deine Kasse passen. Fälligkeit spätestens 24 Stunden vor Saisonende; was am Saisonende noch offen ist, wird rückabgewickelt. Erfolge und Tagesbefehle „Handel“ zählen eine Vertragslieferung ab 500 Talern.</P>
    </>
  );
}
