// Fortschrittszeile oben auf der Lage (UX 0.43, Entscheidung E-1a): „Platz 3 von 8 · 420 bis Platz 2 · Tag 5/42“,
// darunter die Serie der Tagesbefehle („Serie 4 Tage · morgen Bonus“, components/Daily.tsx). Antippen öffnet
// Meldungen → Saison. Daten: social.ranking (zwischengespeichert) und daily.get (ohnehin geladen).
import { useQuery } from "@tanstack/react-query";
import { trpc } from "../../lib/trpc.ts";
import { fmtNum } from "../../lib/names.ts";
import { useNow } from "../../lib/time.ts";
import { useNav } from "../../lib/nav.ts";
import { Icon } from "../../icons.tsx";
import { useDaily } from "../Daily.tsx";
import { seasonDay } from "../Season.tsx";

export function useProgress() {
  const q = useQuery({ ...trpc.social.ranking.queryOptions(), refetchInterval: 5 * 60000 });
  const now = useNow(60000);
  const d = q.data;
  if (!d) return null;
  const rows = [...d.rows].sort((a, b) => a.rank - b.rank);
  const own = rows.find((r) => r.own);
  const above = own ? rows.filter((r) => r.rank < own.rank).at(-1) : undefined;
  return {
    rank: own?.rank ?? null,
    of: rows.length,
    gap: own && above ? Math.max(1, Math.ceil(above.total - own.total)) : null,
    aboveRank: above?.rank ?? null,
    day: d.season ? seasonDay(d.season, now) : null,
  };
}

/** Kurztext für Lage und Desktop-Kopf. */
export function progressText(p: NonNullable<ReturnType<typeof useProgress>>): string {
  const parts: string[] = [];
  if (p.rank !== null) parts.push(`Platz ${p.rank} von ${p.of}`);
  if (p.gap !== null && p.aboveRank !== null) parts.push(`${fmtNum(p.gap)} bis Platz ${p.aboveRank}`);
  else if (p.rank === 1) parts.push("an der Spitze");
  if (p.day) parts.push(`Tag ${p.day.day}/${p.day.days}`);
  return parts.join(" · ");
}

export function ProgressLine() {
  const nav = useNav();
  const p = useProgress();
  const daily = useDaily().data;
  if (!p || (p.rank === null && !p.day)) return null;
  const s = daily?.hasBase ? daily.streak : null;
  const bonusTomorrow = s && s.todayDone && s.nextMilestone === s.length + 1;
  const streak = s && s.length > 0
    ? `Serie ${s.length} ${s.length === 1 ? "Tag" : "Tage"}${bonusTomorrow ? " · morgen Bonus" : s.todayDone ? "" : " · heute noch offen"}`
    : null;
  // Seekarte 2.0 (Entwurf S5Lage): Rangzeile – Platz im Messingkreis, „Platz 3 von 8“ halbfett, darunter Abstand,
  // Saisontag und Serie in Mono; feste Tintenlinie darunter.
  const [head, ...rest] = progressText(p).split(" · ");
  return (
    <button type="button" data-testid="lage-progress" onClick={() => nav.go({ to: "meldungen", sub: "saison" })}
      className="tap w-full text-left flex items-center gap-3 px-0.5 pb-2.5 pt-1 mb-3 border-b-2 border-ink">
      {p.rank !== null ? (
        <span aria-hidden className="shrink-0 w-[42px] h-[42px] rounded-full border-2 border-brass grid place-items-center font-serif font-bold text-[20px]">{p.rank}</span>
      ) : <Icon id="hafenmeister" size={30} className="shrink-0" />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">{head}</span>
        <span className="block mono text-[12px] text-ink2 truncate">
          {rest.join(" · ")}{streak && <>{rest.length > 0 ? " · " : ""}<span data-testid="lage-streak">{streak}</span></>}
        </span>
      </span>
      <span aria-hidden className="text-ink2">›</span>
    </button>
  );
}
