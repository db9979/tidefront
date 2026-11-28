// Handbuch-Kapitel „Weltpolitik“ (docs/REGELN-WELTPOLITIK.md): Gezeit (mit Sturmzeit), Seerat, Ansehen, Ruf, Ächtung,
// Gesuche, Sperre nach Überfall.
// Zahlen aus balance.politik (Grundbalance aus meta, nicht die gerade wirksame).
import type { ReactNode } from "react";
import type { Balance } from "../lib/trpc.ts";
import { beaufort, type PolitikBalance } from "@tidefront/game-core";

function P({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-200 mb-2 leading-relaxed">{children}</p>;
}

const pct = (x: number) => `${String(Math.round(x * 1000) / 10).replace(".", ",")} %`;
const days = (l: number[]) => l.length < 2 ? l.map(String).join("") : `${l.slice(0, -1).join(", ")} und ${l[l.length - 1]}`;
const halfDay = (d: number) => d === 0.5 ? "einen halben Tag" : `${String(d).replace(".", ",")} ${d === 1 ? "Tag" : "Tage"}`;
const bounty = (x: number) => `+${Math.round(x * 100)} %`;

export function PolitikChapter({ b }: { b: Balance | undefined }) {
  const p = (b as { politik?: PolitikBalance } | undefined)?.politik;
  if (!p) return <P>In dieser Runde gibt es keine Weltpolitik.</P>;
  const fee = b!.market.fee;
  const lim = b!.market.dailyLimitShareOfStorage;
  const e = p.effects;
  const a = p.ansehen;
  const g = p.gesuche;
  const s = p.seerat;
  const r = p.ruf; // Stufe 2: globaler Ruf
  return (
    <>
      <P>Die Welt bleibt nicht stehen: Dreimal je Saison verschiebt eine <strong>Gezeit</strong> für {p.gezeit.durationHours} Stunden vorhandene Regeln, der <strong>Seerat</strong> stimmt über Beschlüsse ab, und jeder KI-Spieler merkt sich, wie du mit ihm umgehst (<strong>Ansehen</strong>). Was gerade gilt, steht auf der <strong>Lage</strong> (Zeile Weltpolitik, groß bei offener Abstimmung), ausführlich unter <strong>Meldungen → Saison → Welt</strong> und dort, wo es wirkt (Order, Verträge, Konvoi), mit Restzeit und Wert danach.</P>
      <P><strong>Gezeit:</strong> Die Gezeiten beginnen um Tag {days(p.gezeit.windowStartDays)} (bis zu {halfDay(p.gezeit.spreadDays)} früher oder später), angekündigt {p.gezeit.announceHours} Stunden vorher, mit einer Mitteilung zum Beginn. Die Arten:</P>
      <ul className="text-sm list-disc pl-5 space-y-1 mb-2 text-slate-200">
        <li><strong>Handelskrise</strong> – Börsengebühr {pct(fee * (e.handelskrise.fee ?? 1))} statt {pct(fee)}, Tageslimit {pct(lim * (e.handelskrise.dailyLimit ?? 1))} statt {pct(lim)} des Lagers, Lieferverträge mit KI-Spielern {pct(e.handelskrise.kiBonus ?? 0)} günstiger.</li>
        <li><strong>Rohstoffboom</strong> – ein Gut (nie Stahl) mit {pct((e.rohstoffboom.production ?? 1) - 1)} mehr Produktion und Feldertrag, Kurs {pct(e.rohstoffboom.pricePct ?? 0)}.</li>
        <li><strong>Kartellfehde</strong> – Kartell-Überfälle nur alle {Math.round(b!.pirates.raidIntervalHours * (e.kartellfehde.raidInterval ?? 1))} statt {b!.pirates.raidIntervalHours} Stunden, halb so viele Angriffe auf Felder, häufiger Großflotten.</li>
        {e.sturmzeit ? <li><strong>Sturmzeit</strong> – Sturm schon ab {beaufort((b!.weather?.stormFrom ?? 0.8) * (e.sturmzeit.stormFrom ?? 1))} statt {beaufort(b!.weather?.stormFrom ?? 0.8)} Beaufort, Tiefs {pct((e.sturmzeit.stormStrength ?? 1) - 1)} stürmischer (Schiffe langsamer, Flugzeuge schwächer – die Vorhersage zeigt es); dafür fängt das Kartell Konvois nur halb so oft ab, und Schatzschiffe kommen doppelt so oft.</li> : null}
      </ul>
      <P>Je Saison kommen drei der {p.gezeit.kinds.length} Arten, jede höchstens einmal, die Kartellfehde nie zuerst. Spätestens {p.finaleGapHours} Stunden vor der Ankündigung des Finales ist alles vorbei.</P>
      <P><strong>Seerat:</strong> Er tagt {s.openBeforeHours}–{s.closeBeforeHours} Stunden vor jedem Gezeit-Fenster mit drei Knöpfen: die Gezeit wie geplant, ein Beschluss oder „Ruhige See“. Zusätzlich gibt es an Tag {days(s.weeklyDays)} eine Wochensitzung ({s.weeklyVoteHours} Stunden Abstimmung, {s.weeklyEffectHours} Stunden Wirkung, nie zugleich mit einer Gezeit). Mögliche Beschlüsse:</P>
      <ul className="text-sm list-disc pl-5 space-y-1 mb-2 text-slate-200">
        <li><strong>Handelsfrieden</strong> – Börsengebühr × {String(e.handelsfrieden.fee).replace(".", ",")}, Spielerhandel × {String(e.handelsfrieden.playerTradeFee).replace(".", ",")}</li>
        <li><strong>Geleitschutz</strong> – Kartellchance aller Konvois × {String(e.geleitschutz.convoyCartelChance).replace(".", ",")}</li>
        <li><strong>Gebührensenkung</strong> – Börse und KI-Verträge × {String(e.gebuehrensenkung.fee).replace(".", ",")}</li>
        <li><strong>Gemeinsame Aktion</strong> – neue Weltereignisse mit {pct((e.gemeinsame_aktion.worldEventLoot ?? 1) - 1)} mehr Beute</li>
      </ul>
      <P>Jeder Spieler hat eine geheime, bis zum Schluss änderbare Stimme; alle KI-Spieler zusammen haben eine, offen begründet. Eine Allianz zählt höchstens {pct(s.allianceMaxShare)}. Stimmen weniger als {pct(s.quorumShare)} der aktiven Spieler ab, gilt die Vorgabe; bei Gleichstand gilt „Ruhige See“. Das Ergebnis kommt mit der Post.</P>
      <P><strong>Ansehen</strong> bei jedem KI-Spieler von −100 bis +100, Start 0, jede Saison neu: erfüllter Liefervertrag +{a.contract} (höchstens +{a.contractMaxPerDay} je Tag), erfülltes Gesuch +{a.gesuch}, Vertragsstrafe {a.penalty}, Überfall auf ihn {a.raid}. Pluspunkte wirken umso schwächer, je höher das Ansehen schon ist; jeden Tag verliert es {pct(a.decayPerDay)} Richtung 0. Ab +{a.vertrautFrom} bist du <strong>„vertraut“</strong> (Vertragsbonus {pct(a.bonusDelta.vertraut)}, Kontingent {pct(a.quotaShare.vertraut)}; er bietet dir einen Nichtangriffspakt an, höchstens alle {a.pactOfferEveryDays ?? 7} Tage), bei {a.misstrautTo} oder darunter <strong>„misstraut“</strong> (Bonus {pct(a.bonusDelta.misstraut)}, Kontingent {pct(a.quotaShare.misstraut)}, keine Gesuche). Das Ansehen ändert keine Börsenpreise.</P>
      <P><strong>Nach einem Überfall</strong> schließen Händler und Festung {a.raidBlockHours} Stunden lang nichts mit dir ab. Wer einen selbst gekündigten Pakt mit einem KI-Spieler bricht (Überfall bis {a.pactBreakHours} Stunden nach dem Erlöschen), verliert zusätzlich {Math.abs(a.pactBreak)}. {r ? null : <>Wer bei den KI-Spielern im Mittel bei {a.notoriousMean} oder darunter steht, ist <strong>berüchtigt</strong>: keine Verträge und Gesuche bei Händler und Festung, und wer ihn angreift, bekommt {bounty(a.notoriousBounty)} Kopfgeld auf seine Kampfpunkte.</>}</P>
      {r && <>
        <P><strong>Ruf:</strong> Zusätzlich zum Ansehen bei jedem KI-Spieler hast du einen Ruf bei der ganzen Welt, von −100 bis +100, Start 0, jede Saison neu.</P>
        <ul className="text-sm list-disc pl-5 space-y-1 mb-2 text-slate-200">
          <li><strong>Mehr Ruf:</strong> erfüllter KI-Liefervertrag +{r.contract} (höchstens +{r.contractMaxPerDay} am Tag), erfülltes Gesuch +{r.gesuch}, gezahlte Gebühren an der Börse, bei Lieferverträgen und im Spielerhandel +{r.feePoint} je {r.feePer.toLocaleString("de-DE")} Taler (höchstens +{r.feeMaxPerDay} am Tag; Handel mit verbundenen Spielern – Allianz, Pakt oder Handel in den letzten Tagen – zählt nicht), {r.worldEvent ? <>Kampf gegen ein Weltereignis (Sieg oder mindestens {pct(r.worldEventMinShare ?? 0.05)} seiner Stärke vernichtet) +{r.worldEvent} (höchstens +{r.worldEventMaxPerWeek} je Woche), </> : null}als Stationierter einen Kartell-Überfall im Hafen eines anderen abgewehrt +{r.help} (beim selben Hafen binnen {r.helpPairDays} Tagen weniger), Konvoi oder Feld gegen mindestens {r.cartelHoldMinBoats} Kartellboote gehalten +{r.cartelHold} (höchstens +{r.cartelHoldMaxPerWeek} je Woche).</li>
          <li><strong>Weniger Ruf:</strong> Überfall oder Sammelangriff auf ein Schwachziel ohne Krieg {r.weakRaid}, Vertragsstrafe {r.penalty}, Blockade des Hafens eines Spielers ohne Krieg {r.blockadePerDay} je Tag{r.minesPerDay ? <>, Minentreffer bei einem Spieler ohne Krieg {r.minesPerDay} je Tag</> : null}, Paktbruch (Überfall oder Kriegserklärung bis {r.pactBreakHours} Stunden nach dem Erlöschen eines selbst gekündigten Pakts) {r.pactBreak}.</li>
          <li><strong>Zählt nicht:</strong> die Abwehr im eigenen Hafen und Angriffe auf Gleichstarke, Kriegsgegner, Nester und das Kartell. In den ersten {r.protectionDays} Tagen gibt es keinen Abzug außer der Vertragsstrafe.</li>
          <li><strong>Folgen:</strong> Ab +{r.angesehenFrom} bist du <strong>angesehen</strong> – alle KI-Spieler behandeln dich wie „vertraut“. Bei {r.beruechtigtTo} oder darunter bist du <strong>berüchtigt</strong> – Händler und Festung schließen nichts mit dir ab und stellen keine Gesuche, und wer dich angreift, bekommt {bounty(r.notoriousBounty)} Kopfgeld auf seine Kampfpunkte.</li>
        </ul>
        <P>Pluspunkte wirken umso schwächer, je höher der Ruf schon ist; jeden Tag verliert er {pct(r.decayPerDay)} Richtung 0. Ruf öffnet Türen, ändert aber keine Börsenpreise und zählt nicht für den Rang. Dein Ruf mit Verlauf steht unter Meldungen → Saison → Welt; bei anderen zeigt die Rangliste nur „Angesehen“ oder „Berüchtigt“.</P>
      </>}
      {r && s.aechtung && <P><strong>Ächtung:</strong> Gibt es Berüchtigte, steht in der Wochensitzung des Seerats zusätzlich „Ächtung“ zur Wahl. Niemand wird mit Namen zur Wahl gestellt: Gewinnt sie, trifft sie jeden, der beim Schluss der Sitzung berüchtigt ist – {r.aechtungHours} Stunden lang schließt kein KI-Spieler (auch nicht der Freibeuter) mit ihm ab oder stellt ihm Gesuche, und wer ihn angreift, bekommt {bounty(r.aechtungBounty)} Kopfgeld auf seine Kampfpunkte. Die KI-Spieler stimmen nie für eine Ächtung; Quorum und Allianzdeckel gelten wie immer.</P>}
      <P><strong>Gesuche:</strong> Händler und Festung bitten dich höchstens einmal am Tag um eine Lieferung (etwa {g.qtyHours} Stunden deiner Produktion, 24 Stunden gültig). Das Gesuch findest du bei den <strong>Tagesbefehlen</strong>; Annehmen schließt den Liefervertrag und belegt einen der drei Plätze. Erfüllt: Kaufpreis wie üblich plus <strong>Lohn von {g.rewardHours} Stunden deiner Produktion</strong> aus dem Lager des KI-Spielers und Ansehen +{a.gesuch}. Ist sein Lager leer, gibt es an dem Tag kein Gesuch. Ab Tag {g.lastDay} keine neuen.</P>
    </>
  );
}
