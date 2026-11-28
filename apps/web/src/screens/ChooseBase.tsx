import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { COLS, QUICK_PICKS, ROWS, hexAtLonLat, hexCenter, hexDistanceKm, hexIndex, isTradePortHex, nearestTradePortBySea, placeNameAt, terrainMap } from "@tidefront/world";
import { queryClient, trpc, trpcClient } from "../lib/trpc.ts";
import { useCommand } from "../lib/command.ts";
import { fmtNum } from "../lib/names.ts";
import { HexMap } from "./LazyHexMap.tsx";
import { TacticalIcon } from "../map/TacticalIcon.tsx";
import { Button, ErrorLine, Loading } from "../ui.tsx";
import { NewSeasonNotice } from "../components/Season.tsx";
import { HScroll } from "../components/HScroll.tsx";

type Hex = { col: number; row: number };

export function ChooseBase() {
  const map = useQuery(trpc.world.map.queryOptions());
  const [sel, setSel] = useState<Hex | null>(null);
  const [view, setView] = useState<{ center: Hex; n: number }>({ center: hexAtLonLat(-8, 49), n: 0 });
  const [name, setName] = useState("");
  // UX 0.43 (O-1): Hafenname mit dem Ortsnamen vorbelegt (wie neue Kolonien), solange der Spieler nichts eingetippt hat.
  const [typed, setTyped] = useState(false);
  const pick = (h: Hex, fallback?: string) => {
    setSel(h);
    if (!typed) setName((placeNameAt(hexCenter(h.col, h.row)) ?? (fallback ? `Hafen ${fallback}` : "")).slice(0, 32));
  };
  const [nightHour, setNightHour] = useState<number | null>(23);
  const [showHelp, setShowHelp] = useState(true);
  const cmd = useCommand(
    (i: { key: string; col: number; row: number; name: string; nightShieldStartHour: number | null; tzOffsetMinutes: number; timeZone?: string }) => trpcClient.base.choose.mutate(i),
    () => [trpc.base.pathFilter().queryKey, trpc.world.pathFilter().queryKey],
  );
  const free = useMemo(() => {
    const taken = new Set<string>();
    for (const b of map.data?.bases ?? []) taken.add(`${b.col},${b.row}`);
    for (const n of map.data?.nests ?? []) taken.add(`${n.col},${n.row}`);
    const t = terrainMap();
    const out = new Set<string>();
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      if (t[hexIndex(col, row)] === "coast" && !taken.has(`${col},${row}`) && !isTradePortHex(col, row)) out.add(`${col},${row}`);
    }
    return out;
  }, [map.data]);
  if (!map.data) return <Loading />;
  const isFree = sel !== null && free.has(`${sel.col},${sel.row}`);

  const quick = (lon: number, lat: number, label?: string) => {
    const target = hexAtLonLat(lon, lat);
    let best: Hex | null = null;
    let bestD = Infinity;
    for (const key of free) {
      const [col, row] = key.split(",").map(Number);
      const d = hexDistanceKm(target, { col, row });
      if (d < bestD) { bestD = d; best = { col, row }; }
    }
    if (best) {
      pick(best, label);
      setView((v) => ({ center: best!, n: v.n + 1 }));
      setShowHelp(false);
    }
  };

  const facts = (h: Hex) => {
    const nests = map.data.nests.map((n) => ({ n, d: hexDistanceKm(h, n) })).sort((a, b) => a.d - b.d);
    const near = nests.filter((x) => x.d < 900);
    const others = map.data.bases.map((b) => hexDistanceKm(h, b)).sort((a, b) => a - b);
    return { near, nearest: nests[0], port: nearestTradePortBySea(h), other: others[0] };
  };
  const f = sel && isFree ? facts(sel) : null;

  return (
    <div className="h-full flex flex-col max-w-xl mx-auto">
      <div className="p-3 bg-navy-800/95 border-b border-navy-600">
        <div className="flex items-start justify-between gap-2">
          <h1 className="font-mono text-sm uppercase tracking-widest text-ink">Standort für deinen Heimathafen</h1>
          <button type="button" className="text-xs text-sea-300 underline min-h-[44px] -my-3 px-1 whitespace-nowrap hyphens-manual" onClick={async () => { await trpcClient.auth.logout.mutate(); queryClient.clear(); location.reload(); }}>Abmelden</button>
        </div>
        <NewSeasonNotice />
      </div>
      <div className="flex-1 min-h-0 relative">
        <HexMap data={map.data} selectMode free={free} selected={sel} onSelect={(h) => { pick(h); setShowHelp(false); }} center={view.center} recenter={view.n} zoom={0.3} />
        {showHelp && (
          <div className="absolute inset-x-2 bottom-2 rounded-[4px] bg-navy-800/95 border border-navy-600 p-3 text-xs text-slate-200 backdrop-blur-sm">
            <div className="font-mono text-[11px] uppercase tracking-widest text-ink2 mb-1">Worauf es ankommt</div>
            <ul className="space-y-1 list-disc pl-4">
              <li><b>Piratennester (rote Raute) in der Nähe</b> bringen schnelle Beute – kurze Fahrten, wenig Treibstoff.</li>
              <li><b>Ein Handelshafen (Kreis mit Anker) in der Nähe</b> verkürzt Lieferungen der Börse.</li>
              <li><b>Abstand zu anderen Spielern</b> gibt Ruhe; Nähe macht Handel und Überfälle möglich.</li>
              <li>Die ersten 7 Tage schützt dich der Anfängerschutz.</li>
            </ul>
            <button type="button" className="tap w-full mt-2 rounded-[4px] border border-navy-600 bg-navy-700 font-mono text-[11px] uppercase tracking-widest" onClick={() => setShowHelp(false)}>Verstanden</button>
          </div>
        )}
      </div>
      <div className="bg-navy-800/95 border-t border-navy-600">
        <HScroll className="gap-2 px-3 pt-3 pb-1" role="list" label="Schnellwahl" fade="from-navy-800">
          {QUICK_PICKS.map((q) => (
            <button key={q.name} type="button" role="listitem" onClick={() => quick(q.lon, q.lat, q.name)}
              className="tap shrink-0 rounded-[4px] bg-navy-800 border border-navy-600 px-3 py-1 text-left active:bg-navy-700">
              <div className="text-sm font-semibold">{q.name}</div>
              <div className="text-[11px] text-slate-400 whitespace-nowrap">{q.hint}</div>
            </button>
          ))}
        </HScroll>
        <div className="p-3 pt-2">
          {!sel && <p className="text-sm text-slate-300">Einen Vorschlag aus der Schnellwahl direkt hier darüber oder ein blau markiertes Küstenfeld (freie Küste) auf der Karte antippen.</p>}
          {sel && !isFree && <p className="text-sm text-red-300">Dieses Feld ist keine freie Küste – wähle ein blau markiertes Feld.</p>}
          {sel && isFree && f && (
            <div className="space-y-2">
              <div className="text-xs text-slate-300 grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono">
                <span className="flex items-center gap-1"><TacticalIcon kind="nest" size={16} /> Nester ≤ 900 km</span><span className="text-right">{f.near.length}{f.nearest ? ` (nächstes ${typeof f.nearest.n.level === "number" ? `St. ${f.nearest.n.level}, ` : ""}${fmtNum(f.nearest.d)} km)` : ""}</span>
                <span className="col-span-2 text-[11px] text-slate-400 font-sans">Ein Nest der Stufe 1 in höchstens 300 km ist dir sicher – fehlt es, legt die Hafengründung eines an.</span>
                <span className="flex items-center gap-1"><TacticalIcon kind="port" size={16} /> Handelshafen</span><span className="text-right">{f.port.name}, {fmtNum(f.port.distanceKm)} km</span>
                <span className="flex items-center gap-1"><TacticalIcon kind="other" size={16} /> Nächster Spieler</span><span className="text-right">{f.other === undefined ? "keiner" : `${fmtNum(f.other)} km`}</span>
              </div>
              <input aria-label="Name des Hafens" maxLength={32} className="w-full h-12 rounded-lg field px-3" placeholder="Name des Hafens (2–32 Zeichen)" value={name} onChange={(e) => { setName(e.target.value); setTyped(true); }} />
              {name.trim().length < 2 && <p className="text-xs text-siegel" data-testid="name-hint">Gib deinem Hafen einen Namen (mindestens 2 Zeichen) – dann lässt sich „Heimathafen gründen“ antippen.</p>}
              <label className="flex items-center gap-2 text-sm">
                Nachtschild ab
                <select className="h-11 rounded-lg field px-2" value={nightHour ?? ""} onChange={(e) => setNightHour(e.target.value === "" ? null : Number(e.target.value))}>
                  <option value="">kein Nachtschild</option>
                  {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}:00 Uhr</option>)}
                </select>
              </label>
              <Button
                className="w-full"
                disabled={cmd.busy || name.trim().length < 2}
                onClick={() => void cmd.run({ col: sel.col, row: sel.row, name: name.trim(), nightShieldStartHour: nightHour, tzOffsetMinutes: -new Date().getTimezoneOffset(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined })}
              >
                Heimathafen gründen
              </Button>
            </div>
          )}
          <ErrorLine text={cmd.error} code={cmd.code} />
        </div>
      </div>
    </div>
  );
}
