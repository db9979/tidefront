// Die Karte (PixiJS) wird erst geladen, wenn ein Screen sie zeigt; der erste Start bleibt schlank.
import { lazy, Suspense, type ComponentProps } from "react";
import { Icon } from "../icons.tsx";
import { useTheme } from "../lib/theme.ts";
import { applyMapTheme } from "../map/palette.ts";

const Inner = lazy(() => import("./HexMap.tsx").then((m) => ({ default: m.HexMap })));

export type HexMapProps = ComponentProps<typeof Inner>;

function MapLoading() {
  return (
    <div className="w-full h-full grid place-items-center bg-paper">
      <div className="flex flex-col items-center gap-2 text-slate-400">
        <Icon id="nav-karte" size={40} className="animate-pulse" />
        <span className="font-mono uppercase tracking-widest text-[11px] text-ink2">Karte wird geladen …</span>
      </div>
    </div>
  );
}

export function HexMap(props: HexMapProps) {
  // „Seekarte 2.0“: Farbsatz hell/dunkel; ein Moduswechsel baut die Karte mit den neuen Farben neu auf.
  const theme = useTheme();
  applyMapTheme(theme);
  return (
    <Suspense fallback={<MapLoading />}>
      <Inner key={theme} {...props} />
    </Suspense>
  );
}
