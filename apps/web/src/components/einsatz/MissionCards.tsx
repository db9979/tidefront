// Truppen → Einsatz, „Unterwegs“: laufende Missionen als Logbuch-Einträge (Zustandsstreifen, Art, Ziel, Restzeit groß,
// Fortschritt Hin-/Rückfahrt, Verband, Ladung im Spaltensatz, Zurückrufen). Leer: ruhiger Hafen als Zeichnung, ein Satz und ein Knopf.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { trpc, type BaseData, type MapData } from "../../lib/trpc.ts";
import { departureKind } from "../../lib/departure.ts";
import type { Target } from "../../App.tsx";
import { fmtNum, label } from "../../lib/names.ts";
import { fmtDuration } from "../../lib/time.ts";
import { Icon } from "../../icons.tsx";
import { Bar, Card, SmallButton, UnitChips } from "../../ui.tsx";
import { LineIcon, type LineIconId } from "../LineIcon.tsx";
import { spyKindText } from "../SpyPlan.tsx"; // Nachrichtendienst
import { RecallSheet, missionHex, missionPhase, targetName } from "../MissionSheet.tsx";
import { OpsMissionLine } from "../AllianceOps.tsx"; // Allianz-Ops
import { LiftBlockade } from "../Naval.tsx"; // See: Blockade aufheben
import { FieldMissionLine } from "../Fields.tsx"; // Felder
import { CalmHarborArt } from "./art.tsx";
import { PatrolLine } from "../PatrolLine.tsx"; // Lagebild Stufe 2

type MissionData = BaseData["missions"][number];

function title(m: MissionData): string {
  return m.spy ? spyKindText(m.spy.kind) : m.allianceRaidId ? label("sammelangriff") : label(m.type);
}

/** Zustand einer Mission: Streifen links (7 px), Symbol und Wort in der Zustandsfarbe – nie nur Farbe (Hafenpapier). */
interface Phase { word: string; icon: LineIconId; text: string; stripe: string }

function phaseOf(m: MissionData, air: boolean): Phase | null {
  if (m.status === "outbound") return { word: air ? "Hinflug" : "Hinfahrt", icon: "arrow", text: "text-accent-ink", stripe: "tf-stripe-frame" };
  if (m.status === "returning") return m.recalled
    ? { word: "zurückgerufen", icon: "recall", text: "text-messing", stripe: "tf-stripe-hatch" }
    : { word: air ? "Rückflug" : "Rückfahrt", icon: "recall", text: "text-accent-ink", stripe: "tf-stripe-hatch" };
  if (m.status === "holding" && m.patrol) return { word: "auf Station", icon: "compass", text: "text-accent-ink", stripe: "bg-accent" }; // Lagebild Stufe 2
  if (m.status === "holding") return { word: "Blockade", icon: "shield", text: "text-ink", stripe: "bg-ink" };
  if (m.status === "stationed") return { word: "vor Ort", icon: "anchor", text: "text-moos", stripe: "bg-moos" };
  if (m.status === "staged") return { word: "bereit", icon: "flag", text: "text-messing", stripe: "bg-brass" };
  return null;
}

export function MissionsCard({ base, map, now, onShowOnMap }: { base: BaseData; map: MapData | undefined; now: number; onShowOnMap: (t: Target) => void }) {
  const [recallId, setRecallId] = useState<number | null>(null);
  const recall = base.missions.find((x) => x.id === recallId && x.status === "outbound");
  return (
    <Card title={`Unterwegs ${base.activeMissions}/${base.missionSlots}`}>
      {base.missions.length === 0 ? (
        <div className="flex items-center gap-3">
          <CalmHarborArt width={112} />
          <div className="flex-1 min-w-0">
            <p className="font-serif italic text-[15px] leading-snug">Alle Schiffe liegen im Hafen.</p>
            <SmallButton className="mt-1" onClick={() => onShowOnMap({ col: base.col, row: base.row })}>Ziel auf der Karte</SmallButton>
          </div>
        </div>
      ) : (
        <ul>
          {base.missions.map((m) => (
            <MissionItem key={m.id} m={m} base={base} map={map} now={now} onShowOnMap={onShowOnMap} onRecall={() => setRecallId(m.id)} />
          ))}
        </ul>
      )}
      {recall && <RecallSheet mission={recall} name={targetName(map, recall.target.col, recall.target.row)} now={now} onClose={() => setRecallId(null)} />}
    </Card>
  );
}

function MissionItem({ m, base, map, now, onShowOnMap, onRecall }: { m: MissionData; base: BaseData; map: MapData | undefined; now: number; onShowOnMap: (t: Target) => void; onRecall: () => void }) {
  const meta = useQuery({ ...trpc.meta.queryOptions(), staleTime: Infinity });
  const moving = m.status === "outbound" || m.status === "returning";
  const ph = missionPhase(m, now);
  const phase = phaseOf(m, departureKind(m.units ?? {}, meta.data?.balance) === "luft");
  const left = (m.status === "outbound" ? m.arriveAtMs : m.returnAtMs) - now;
  const where = m.target.kind === "kartell" ? "Kartell-Informanten" : targetName(map, m.target.col, m.target.row);
  const units = m.status === "returning" || m.status === "stationed" ? m.returning : m.units;
  const cargo = Object.entries(m.cargoHome ?? {}).filter(([, v]) => v > 0);
  const out = m.status === "outbound";
  // Hafenpapier (Entwurf V1-Einsatz): Rubrikzeile (Art · Zustand), Ziel in Newsreader, Restzeit groß, Ladung im Spaltensatz.
  return (
    <li className="grid grid-cols-[7px_minmax(0,1fr)] gap-3.5 py-3.5 border-b border-rule last:border-b-0" data-mission={m.id}>
      <div aria-hidden="true" className={`tf-stripe ${phase?.stripe ?? "bg-rule"}`} />
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2 text-[11px] leading-none font-bold uppercase tracking-[0.08em]">
          <span className="text-ink2 truncate inline-flex items-center gap-1.5"><Icon id={m.type} size={18} />{title(m)}</span>
          {phase && <span className={`shrink-0 text-[13px] inline-flex items-center gap-1.5 ${phase.text}`}><LineIcon id={phase.icon} size={16} stroke={2.2} />{phase.word}</span>}
        </div>
        <div className="flex items-center justify-between gap-2.5 mt-1.5">
          <div className="min-w-0">
            <div className="font-serif font-medium text-[22px] leading-[1.15] truncate">→ {where}</div>
            {moving && (
              <div className="mt-1 leading-none">
                <span className="block text-[12px] text-ink2 mb-0.5">{out ? "Ankunft in " : "Zurück in "}</span>
                <span className="mono font-semibold text-[28px] tracking-[-0.02em] leading-[1.1]">{fmtDuration(Math.max(0, left))}</span>
              </div>
            )}
          </div>
          <button type="button" aria-label="Auf der Karte" title="Auf der Karte"
            onClick={() => onShowOnMap(moving ? { ...missionHex(m, { col: base.col, row: base.row }, now), missionId: m.id } : { col: m.target.col, row: m.target.row })}
            className="tap w-11 h-11 shrink-0 grid place-items-center rounded-[2px] border border-ink text-ink">
            <LineIcon id="pin" size={20} stroke={1.6} />
          </button>
        </div>

        {moving && (
          <div className="mt-2.5">
            <Bar value={ph.progress} />
            <div className="flex justify-between text-[11px] text-ink2 mt-1" aria-hidden="true">
              {m.campaign ? <span>Ziel {m.campaign.index + 1} von {m.campaign.targets.length}</span> : <><span>{out ? "Hafen" : "Ziel"}</span><span>{out ? "Ziel" : "Hafen"}</span></>}
            </div>
          </div>
        )}

        <div className="text-[13px] mt-2"><UnitChips counts={units} /></div>
        {cargo.length > 0 && (
          <div className="mt-2.5">
            <div className="font-serif italic font-medium text-[15px] text-ink2">Ladung</div>
            <div className="tf-cargo mt-1">
              {cargo.map(([id, v]) => (
                <div key={id} className="flex flex-col gap-0.5"><span className="mono font-semibold text-[15px]">{fmtNum(v)}</span><span className="text-[11px] text-ink2">{label(id)}</span></div>
              ))}
            </div>
          </div>
        )}

        {m.type === "besetzen" && m.status === "stationed" ? <div className="text-sm mt-1"><FieldMissionLine missionId={m.id} /></div>
          : m.status === "staged" || m.status === "stationed" ? <div className="text-sm mt-1"><OpsMissionLine m={m} /></div>
          : m.status === "holding" && m.patrol ? <PatrolLine m={m} now={now} />
          : m.status === "holding" ? <div className="text-sm mt-1"><div className="text-sea-300">Blockade läuft</div><LiftBlockade missionId={m.id} /></div>
          : null}

        {out && m.arriveAtMs > now && (
          <button type="button" onClick={onRecall} className="tap mt-1 -mb-2 inline-flex items-center gap-1.5 text-accent-ink font-semibold text-[14px]">
            <LineIcon id="recall" size={16} />Zurückrufen
          </button>
        )}
      </div>
    </li>
  );
}
