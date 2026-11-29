// Stationierte Verbündete im Lagebild eines Spielerhafens (Aufklärung, Dossier, Probekampf): Besitzer und Einheiten bzw.
// nur die Größenklasse bei dichtem Nebel (game-core scout-guests.ts).
import type { ScoutGuest } from "@tidefront/game-core";
import { CountsLine } from "../ui.tsx";

const SIZE: Record<string, string> = { klein: "klein", mittel: "mittel", gross: "groß" };

/** Zeile „Stationierte Verbündete“; ohne Angabe (älterer Bericht) nichts. */
export function ScoutGuestsLine({ guests }: { guests: ScoutGuest[] | undefined | null }) {
  if (!guests) return null;
  return (
    <div data-testid="scout-guests">
      <span className="text-slate-400">Stationierte Verbündete:</span>{" "}
      {guests.length === 0 ? "keine" : guests.map((g, k) => (
        <span key={k}>
          {k > 0 ? "; " : ""}
          <strong>{g.owner}</strong>: {g.units ? <CountsLine counts={g.units} /> : `Verband ${SIZE[g.size ?? ""] ?? "unbekannter Größe"} (Nebel – Einheiten nicht erkennbar)`}
        </span>
      ))}
    </div>
  );
}

/** Kurzer Text für den Probekampf: was an Gästen eingerechnet ist. */
export function guestsProbeText(guests: ScoutGuest[] | undefined): string | null {
  if (!guests) return null;
  if (guests.length === 0) return "Laut Aufklärung keine stationierten Verbündeten.";
  const counted = guests.filter((g) => g.units).map((g) => g.owner);
  const sized = guests.filter((g) => !g.units).map((g) => g.owner);
  const parts: string[] = [];
  if (counted.length) parts.push(`Stationierte Verbündete eingerechnet (${counted.join(", ")}) – sie kämpfen unter den Werten des Hafens.`);
  if (sized.length) parts.push(`Nur als Größenklasse bekannt und nicht eingerechnet: ${sized.join(", ")}.`);
  return parts.join(" ");
}
