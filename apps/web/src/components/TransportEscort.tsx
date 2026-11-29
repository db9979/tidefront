// Transport: Geleit-Empfehlung wie an der Börse (EscortAdvice). Jeder Transport fährt als Konvoi; seine Kriegsschiffe sind
// das Geleit (Server: createConvoy mit escort = Einheiten der Mission). Das Kartell würfelt mit der Luftlinie Start–Ziel
// und dem Warenwert der Ladung (keine Börsen-Ermäßigung). „Empfehlung übernehmen“ setzt die Kriegsschiffe im Verband,
// Frachter und andere Einheiten bleiben.
import { useQuery } from "@tanstack/react-query";
import { escortCapable, type Balance as CoreBalance } from "@tidefront/game-core";
import { hexDistanceKm } from "@tidefront/world";
import { trpc, type BaseData } from "../lib/trpc.ts";
import { EscortAdvice } from "./EscortAdvice.tsx";

type Counts = Record<string, number>;

export function TransportEscort({ base, cargo, target, units, trip, onApply }: {
  base: BaseData;
  /** Ladung des Transports. */
  cargo: Counts;
  target: { col: number; row: number };
  /** Gewählter Verband (Kriegsschiffe darin = Geleit). */
  units: Counts;
  /** Aus der Vorschau: Weglänge über Wasser und Rückkehr; fehlt sie, Luftlinie und Konvoigeschwindigkeit. */
  trip?: { km: number; returnAtMs: number } | null;
  onApply: (units: Counts) => void;
}) {
  const meta = useQuery({ ...trpc.meta.queryOptions(), staleTime: Infinity });
  const b = meta.data?.balance;
  if (!b) return null;
  const core = b as unknown as CoreBalance;
  const value = Object.entries(cargo).reduce((s, [r, n]) => s + n * (b.market.refPrice[r] ?? 0), 0);
  if (!(value > 0)) return null;
  const riskKm = hexDistanceKm(base, target);
  const km = trip?.km ?? riskKm;
  const awayHours = trip ? Math.max(0, trip.returnAtMs - Date.now()) / 3_600_000 : (2 * km) / (b.market.convoySpeedKmh || 45);
  const escort = Object.fromEntries(Object.entries(units).filter(([id, n]) => n > 0 && escortCapable(id, core)));
  const apply = (rec: Counts) => {
    const rest = Object.fromEntries(Object.entries(units).filter(([id]) => !escortCapable(id, core)));
    onApply({ ...rest, ...rec });
  };
  return (
    <div data-testid="transport-geleit">
      <EscortAdvice base={base} cargoValue={value} riskKm={riskKm} market={false} trip={{ km, awayHours }} escort={escort} onApply={apply}
        note="Die Kriegsschiffe im Verband fahren als Geleit mit; „Empfehlung übernehmen“ setzt sie, Frachter und Landungsschiffe bleiben." />
    </div>
  );
}
