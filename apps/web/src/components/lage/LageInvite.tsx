// Lage → „Spieler ohne Allianz – einladen“ (Server lage.invitable, engine/lage-invite.ts): nur für Führung und Offiziere
// einer Allianz mit freien Plätzen; je Name ein Knopf „Einladen“ (alliance.invite). Nach dem Einladen verschwindet der
// Name (offene Einladung); Ablehnungen stehen darunter.
import { useQuery } from "@tanstack/react-query";
import { queryClient, trpc, trpcClient } from "../../lib/trpc.ts";
import { useAct } from "../../lib/act.ts";
import { Icon } from "../../icons.tsx";
import { ErrorLine } from "../../ui.tsx";
import { LageGroup } from "./LageList.tsx";

export function LageInvite() {
  const q = useQuery({ ...trpc.lage.invitable.queryOptions(), refetchInterval: 120_000 });
  const act = useAct();
  const d = q.data;
  if (!d?.show) return null;
  const invite = async (playerId: number) => {
    const r = await act.run(() => trpcClient.alliance.invite.mutate({ playerId }));
    if (r) await queryClient.invalidateQueries(trpc.lage.invitable.queryFilter());
  };
  return (
    <LageGroup title="Spieler ohne Allianz – einladen" count={d.players.length} testId="lage-invite">
      <li className="list-none text-xs text-ink2 pb-1">
        {d.free === 1 ? "1 Platz frei" : `${d.free} Plätze frei`}{d.tag ? ` in [${d.tag}]` : ""} · zuletzt aktiv, ohne Allianz
      </li>
      {d.players.map((p) => (
        <li key={p.id} className="border-b border-dotted border-rule last:border-b-0 flex items-center gap-2" data-lage-row="einladen">
          <span className="shrink-0"><Icon id="sammelangriff" size={24} /></span>
          <span className="flex-1 min-w-0 py-2">
            <span className="block text-sm leading-snug font-semibold truncate">{p.name}</span>
            <span className="block text-xs text-ink2">{p.days === 1 ? "seit 1 Tag dabei" : `seit ${p.days} Tagen dabei`}</span>
          </span>
          <button type="button" disabled={act.busy} onClick={() => void invite(p.id)}
            className="tap shrink-0 rounded-lg btn-quiet font-display uppercase tracking-[0.1em] text-[12px] px-3 py-2 disabled:opacity-50">
            Einladen
          </button>
        </li>
      ))}
      {act.error && <li className="list-none"><ErrorLine text={act.error} code={act.code} /></li>}
    </LageGroup>
  );
}
