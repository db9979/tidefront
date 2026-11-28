// Handbuch-Kapitel „Admirale“: Plätze, Kosten, Ränge, Spezialisierungen, Erfahrung und Risiko; Zahlen aus der Balance.
import type { ReactNode } from "react";
import type { Balance } from "../lib/trpc.ts";
import { fmtNum } from "../lib/names.ts";
import { bonusText } from "./Admirals.tsx";

function P({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-200 mb-2 leading-relaxed">{children}</p>;
}

export function AdmiralChapter({ b }: { b: Balance | undefined }) {
  const a = b?.admirals;
  if (!a) return <P>Admirale gibt es in dieser Saison nicht.</P>;
  const r = a.risk;
  const second = a.ranks[a.secondSpecFromRank - 1];
  return (
    <>
      <P>In der <strong>Hafenkommandantur</strong> ernennst du Admirale (Truppen → Admirale): {a.slots.base} Platz, je {a.slots.perHarborLevels} Stufen Hafenkommandantur einer mehr, höchstens {a.slots.max}. Ein Admiral kostet {fmtNum(a.cost.credits)} Taler und {fmtNum(a.cost.elektronik)} Elektronik. Den Namen wählst du aus einer Liste oder lässt ihn auslosen.</P>
      <P><strong>Ränge:</strong> {a.ranks.map((x) => `${x.name} (ab ${fmtNum(x.minXp)} Erfahrung, ${Math.round(x.factor * 100)} % Wirkung)`).join(" → ")}. Beim Ernennen wählst du eine Spezialisierung, ab {second?.name ?? `Rang ${a.secondSpecFromRank}`} eine zweite.</P>
      <ul className="text-sm text-slate-200 mb-2 list-disc ml-5 space-y-1">
        {Object.entries(a.specs).map(([id, s]) => (
          <li key={id}>
            <strong>{s.name}:</strong> {s.text}
            {s.mission ? ` Auf Mission ${bonusText(s.mission)}.` : ""}
            {s.defense ? ` Daheim ${bonusText(s.defense)}.` : ""}
            {s.harbor ? ` Als Hafenkommandant ${bonusText(s.harbor)}.` : ""}
          </li>
        ))}
      </ul>
      <P><strong>Wo ein Admiral wirkt:</strong> nur auf den Verband, den er führt (Missionsplanung → „Führung“, auch gegen Weltereignisse und Rohstofffelder), oder als <strong>Hafenkommandant</strong> auf die Verteidigung deines Hafens – gegen Einzelüberfälle und das Kartell; gegen Sammelangriffe und die Großflotte wirkt nur seine passive Hafenwirkung. Ist der Hafenkommandant unterwegs, verwundet oder gefangen, fehlt er daheim.</P>
      <P><strong>Wie stark:</strong> Die Werte gelten im höchsten Rang (Admiral); ein Kapitän zur See bringt die Hälfte. Eine Kampf-Spezialisierung bringt etwa 10 % Kampfwert, zwei etwa 15 %. „Angriff“ stärkt die Schiffe, „Landungstrupp“ die Landung (Piratennester, Rohstofffelder, Spielerhäfen) – dort entscheidet der Bodenkampf. Am meisten zählt das im knappen Kampf: Ein Verband, der ein Nest gerade so schafft, siegt mit einem Landungstrupp-Admiral deutlich öfter. „Beutemeister“ erhöht auch die feste Beute aus Piratennestern (der Laderaum begrenzt weiter). Die Wirkung steht in der Planung unter „Führung“, ist im Probekampf eingerechnet, steht im Kampfbericht und wird mit Forschung und Veteranen multipliziert.</P>
      <P><strong>Auf Feldern:</strong> Nach einer Feldeinnahme bleibt der Admiral bei der Besatzung, führt sie bei Angriffen und kehrt mit ihr heim. Ziehst du ihn ab, fährt er allein heim.</P>
      <P><strong>KI-Spieler</strong> ernennen ab Hafenkommandantur Stufe 1 ebenfalls einen Admiral, zu denselben Kosten: Freibeuter einen Landungstrupp für ihre Überfälle, die Festung „Verteidigung“ als Hafenkommandant.</P>
      <P><strong>Erfahrung</strong> gibt es nur für Siege: zerstörte gegnerische Lebenspunkte / {a.xp.hpPerXp}, mindestens {a.xp.minWin}, höchstens {a.xp.maxPerBattle} je Kampf. Beförderungen erfolgen von selbst.</P>
      <P><strong>Risiko:</strong> Verliert sein Verband einen Kampf mit mehr als {Math.round(r.lossShare * 100)} % Verlusten, wird ein Würfel mit {r.die} Seiten (W{r.die}) geworfen; der Wurf steht im Kampfbericht. Bei {r.fallenMax} fällt der Admiral, bei {r.fallenMax + 1}–{r.capturedMax} gerät er in Gefangenschaft ({r.captiveHours} Stunden oder {fmtNum(r.ransomCredits)} Taler Lösegeld; der Sieger bekommt ihn nicht), bei {r.capturedMax + 1}–{r.woundedMax} ist er {r.woundedHours} Stunden verwundet, ab {r.woundedMax + 1} bleibt er unversehrt. Vom Admiral eines gegnerischen Spielers zeigt der Kampfbericht nur Rang und Namen, nicht seinen Einfluss; sein Schicksal sieht nur, wer den Kampf gewonnen hat.</P>
    </>
  );
}
