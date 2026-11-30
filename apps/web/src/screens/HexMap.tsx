// Hexkarte mit PixiJS: Gelände einmal gezeichnet, Beschriftungen und Symbole in fester Bildschirmgröße,
// Missionen mit Route und Schiff, Schwenken per Ziehen, Zoomen per Zwei-Finger, Mausrad oder Knöpfe.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Application, Container, Graphics, type Ticker } from "pixi.js";
import {
  HEX_SIZE_KM,
  MAP_LABELS,
  TRADE_PORTS,
  hexCenterXY,
  inGrid,
} from "@tidefront/world";
import type { MapData } from "../lib/trpc.ts";
import { MapToolbar } from "../map/MapControls.tsx";
import { serverNow, useNow } from "../lib/time.ts";
import { registerSnapshotSurface } from "../lib/screenshot.ts";
import { buildTerrain, hexPoints, xyOf } from "../map/terrain.ts";
import { Graticule } from "../map/graticule.ts";
import { installViewHook } from "../map/view-hook.ts";
import { chartFrame, mapClip, tappedHex } from "../map/frame.ts"; // Kartenrahmen, Maske, Tippen auf Zeichen
import { MAP_RESOLUTION } from "../map/density.ts"; // Karte 2: volle Gerätepixeldichte
import { renderOnDemand } from "../map/render-loop.ts";
import { COLORS } from "../map/terrain-raster.ts"; // Farbsatz hell/dunkel
import { MAP_BOUNDS, attachGestures, clampScale, clampView, minScale, zoomAround } from "../map/gestures.ts";
import { INK, SEE, compassRose, dotSymbol, mapLabel, nameTag, portSymbol } from "../map/symbols.ts";
import { LOD_NEAR, LOD_OVERVIEW, fade, layout, pinScale, snap, type Pinned } from "../map/lod.ts";
import { LOD_NAMES, PRIO, buildMarkers } from "../map/markers.ts"; // Häfen, Nester, Wracks
import { Stacks, type StackEntity, type StackEntry } from "../map/stack-layer.ts"; // Ruhige Karte: Stapel mit Zahl
import { StackList, type StackPick } from "../map/StackList.tsx";
import { buildWeatherLayer, type WeatherLayer } from "../map/weather.ts"; // Wetterschicht (v1.6)
import type { WeatherBalance } from "@tidefront/game-core";
import { buildSoundings } from "../map/soundings.ts";
// Weltereignisse des Kartells (eigene Ebene unter den Hafenzeichen)
import { buildWorldEventLayer, type MapWorldEvent } from "../map/world-events.ts";
import { buildNavalLayer, type MapNaval } from "../map/naval.ts"; // See: Minen/Blockade/Konvoi
import { buildFieldLayer, type MapField } from "../map/fields.ts"; // Felder: Rohstofffelder und Allianzzonen
import { drawSelection, type HarborOverlay } from "../map/selection.ts"; // Auswahl, aktiver Hafen, Reichweite
import { buildRouteLayer, drawMovers, followedMissionIds, shipEntities, type MapMission } from "../map/movers.ts"; // Routen und eigene Verbände
import { buildFleetLayer, buildIntelLayer, buildMarkLayer, buildPostLayer, type IntelLayer, type MapIntel } from "../map/intel.ts"; // Lagebild: Nebel, Sensoren, Verbände, Posten, Wegpunkte

export type { MapMission };

/** Kartenschriften vor dem ersten Zeichnen laden (Pixi rastert Text über das Canvas). */
const FONTS = ["600 12px Newsreader", "italic 600 12px Newsreader", "600 12px Inter", "500 10px 'JetBrains Mono'"];
const fontsReady = () => Promise.all(FONTS.map((f) => document.fonts?.load(f))).catch(() => undefined);

export interface HexMapProps {
  data: MapData;
  /** Weitere Symbolknöpfe in der Leiste unter +/− (z. B. „Mein Hafen“, Wetter). */
  controls?: ReactNode;
  selected: { col: number; row: number } | null;
  onSelect: (h: { col: number; row: number }) => void;
  /** Tipp auf einen eigenen Verband (Schiffssymbol): Missions-ID. */
  onMissionTap?: (missionId: number) => void;
  /** Hervorgehobener Verband (pulsierender Ring). */
  focusMission?: number | null;
  selectMode?: boolean;
  center?: { col: number; row: number } | null;
  /** Anfangszoom beim Zentrieren (Vorgabe 0,35). */
  zoom?: number;
  /** Ändern erzwingt erneutes Zentrieren auf `center`. */
  recenter?: number;
  /** Im Auswahlmodus: freie Felder ("col,row"), die hervorgehoben werden. */
  free?: Set<string>;
  home?: { col: number; row: number } | null;
  missions?: MapMission[];
  alert?: boolean;
  /** Weltereignisse (Schatzschiff, Großflotte, Belagerung). */
  events?: MapWorldEvent[];
  naval?: MapNaval; // See: Minenfelder, Blockaden, Konvois
  fields?: { list: MapField[]; linkKm: number }; // Felder
  /** Wetterschicht (Wolken, Sturm, Nebel); fehlt sie, ist die Schicht aus. */
  weather?: WeatherBalance | null;
  /** Mehrere Häfen: aktiven Hafen hervorheben, Reichweitenkreis der Gründung. */
  harbors?: Omit<HarborOverlay, "multi"> | null;
  /** Lagebild: gestrichelte Sensorgrenzen zeigen (Vorgabe an). */
  showSensors?: boolean;
  /** Lagebild Stufe 2: Wegpunkte bzw. Ziele der Planung (nummeriert), loop = Runde der Patrouille. */
  marks?: { list: { col: number; row: number }[]; loop: boolean } | null;
  /** Seewege: geplante Route der Missionsplanung (Wegpunkte); fehlt = keine Route gezeichnet. */
  plannedRoute?: { hexes: [number, number][] } | null;
}

export interface Scene {
  app: Application;
  world: Container;
  free: Graphics;
  routes: Graphics;
  pinnedLayer: Container;
  markerLayer: Container;
  selection: Graphics;
  pinnedStatic: Pinned[];
  pinnedMarkers: Pinned[];
  ships: Map<number, Container>;
  alert: Graphics | null;
  grid: Container;
  graticule: Graticule;
  compass: Container;
  /** Karte 2: Lage der Hafen-/Nestzeichen (am Ufer) mit ihrem Feld – Tippen auf das Zeichen wählt sein Feld. */
  markerHexes: { x: number; y: number; col: number; row: number }[];
  /** Karte 2: nach Änderungen eine Weile mit voller Rate zeichnen (map/render-loop.ts). */
  kick: () => void;
  /** Ruhige Karte: oberste Ebene (eigener Hafen, darüber die Stapel-Chips), Verbände liegen darunter. */
  top: Container; ownLayer: Container; stacks: Stacks;
  /** Einheiten der Stapel je Quelle. */
  ents: { markers: StackEntity[]; events: StackEntity[]; ships: StackEntity[] };
}

/** Sichtbarkeit und Größe aller Zeichen bei Zoom- oder Datenänderung neu bestimmen (zuerst die Stapel). */
function relayout(s: Scene): void {
  const sc = s.world.scale.x;
  s.stacks.compute([...s.ents.markers, ...s.ents.events, ...s.ents.ships], sc, s.pinnedStatic);
  layout([s.pinnedStatic, s.pinnedMarkers], sc);
  s.stacks.place(sc);
}

export function HexMap(props: HexMapProps) {
  const { data, selected, onSelect, selectMode, center, zoom, recenter, free, home, missions, alert, events, weather, naval, fields } = props;
  const weatherLayer = useRef<WeatherLayer | null>(null);
  const intelLayer = useRef<IntelLayer | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const [ready, setReady] = useState(false);
  const [pick, setPick] = useState<StackPick | null>(null); // Auswahlliste eines Stapels
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onMissionRef = useRef(props.onMissionTap);
  onMissionRef.current = props.onMissionTap;
  const ownCount = data.bases.filter((b) => b.own).length;
  const intelKey = JSON.stringify(data.intel); // Lagebild: Nebel nur bei geänderter Sicht neu zeichnen
  const followedKey = followedMissionIds(missions).join(","); // Seewege: Aufhellung der eigenen Verbände wandert mit
  const harbors = props.harbors ? { ...props.harbors, multi: ownCount > 1 } : null;
  const live = useRef({ selected, home, missions, alert, focus: props.focusMission ?? null, harbors });
  live.current = { selected, home, missions, alert, focus: props.focusMission ?? null, harbors };

  // Aufbau (einmal)
  useEffect(() => {
    const el = host.current!;
    let destroyed = false;
    const app = new Application();
    const cleanups: (() => void)[] = [];
    // „Fehler melden“: Kartenbild für den Screenshot (WebGL ohne preserveDrawingBuffer).
    const shot = registerSnapshotSurface();
    cleanups.push(() => shot.dispose());
    void app
      .init({ resizeTo: el, background: COLORS.sea, antialias: true, resolution: MAP_RESOLUTION, autoDensity: true })
      .then(fontsReady)
      .then(() => {
        if (destroyed) {
          app.destroy(true);
          return;
        }
        el.appendChild(app.canvas);
        app.canvas.style.touchAction = "none";
        app.canvas.style.display = "block";
        // Vor der Aufnahme auf die aktuelle Größe des Kartenrahmens bringen und Randzeichen neu setzen,
        // sonst schneidet der Rahmen eine veraltete, breitere Fläche ab (Windrose am rechten Rand).
        shot.ready(app.canvas, () => {
          app.resize();
          tick(app.ticker);
          app.render();
        });
        // resizeTo hört nur auf Fenstergrößen; Größenänderungen des Rahmens (Info-Blatt, Overlays) zusätzlich.
        const ro = new ResizeObserver(() => app.queueResize());
        ro.observe(el);
        cleanups.push(() => ro.disconnect());
        const world = new Container();
        app.stage.addChild(world);
        const terrain = buildTerrain(() => scene.current?.kick()); // Gelände: Raster kommt in Schritten nach (Karte 2)
        world.addChild(terrain.root);
        const graticule = new Graticule();
        world.addChild(graticule.lines);
        world.addChild(chartFrame());
        const freeG = new Graphics();
        const routes = new Graphics();
        const pinnedLayer = new Container();
        const markerLayer = new Container();
        const selection = new Graphics();
        world.addChild(freeG, routes, markerLayer, pinnedLayer, selection);
        const routesMask = mapClip(); // Routen und wandernde Sichtkreise enden am Kartenrahmen (normale Maske)
        world.addChild(routesMask);
        routes.mask = routesMask;
        const top = new Container(); // eigener Hafen und Stapel-Chips über allem (Verbände: addChildAt darunter)
        const ownLayer = new Container();
        const stacks = new Stacks();
        top.addChild(ownLayer, stacks.layer);
        world.addChild(top);

        // Lotungen, Beschriftungen und Handelshäfen (fest)
        const pinnedStatic: Pinned[] = [];
        for (const t of buildSoundings()) {
          pinnedLayer.addChild(t);
          pinnedStatic.push({ obj: t, min: LOD_NEAR + 0.1, fixed: true });
        }
        for (const l of MAP_LABELS) {
          const t = mapLabel(l.name, l.kind, l.size);
          const p = xyOf(l.lon, l.lat);
          t.position.set(p.x, p.y);
          pinnedLayer.addChild(t);
          const big = l.size >= 1.25;
          pinnedStatic.push(l.kind === "sea"
            ? { obj: t, max: big ? 0.9 : 1.2, fixed: true, prio: big ? PRIO.ocean : PRIO.sea }
            : { obj: t, max: 0.5, fixed: true, prio: l.size >= 1 ? PRIO.bigRegion : PRIO.region });
        }
        for (const [lon, lat, name] of TRADE_PORTS) {
          const p = xyOf(lon, lat); // Karte 2: an der echten Lage (Spielfeld: tradePortHexes, nächstes Küstenfeld)
          const at = (obj: Container, pin: Omit<Pinned, "obj">) => {
            obj.position.set(p.x, p.y);
            pinnedLayer.addChild(obj);
            pinnedStatic.push({ obj, ...pin });
          };
          // Übersicht: kleiner Ring; danach Ankerzeichen, Name erst näher und nur ohne Überlappung
          at(dotSymbol(INK, 2.6, 0.8, true), { max: LOD_OVERVIEW, fixed: true, solid: true }); // solid: Schilder weichen aus
          at(portSymbol(), { min: LOD_OVERVIEW, solid: true });
          at(nameTag(name, INK, 11), { min: LOD_NAMES, fixed: true, prio: PRIO.port });
        }
        app.stage.addChild(graticule.labels);
        const compass = compassRose();
        app.stage.addChild(compass);

        const s: Scene = {
          app, world, free: freeG, routes, pinnedLayer, markerLayer, selection, pinnedStatic,
          pinnedMarkers: [], ships: new Map(), alert: null, grid: terrain.grid, graticule, compass, markerHexes: [], kick: () => {},
          top, ownLayer, stacks, ents: { markers: [], events: [], ships: [] },
        };
        scene.current = s;

        let lastScale = -1;
        let lastMove = 0;
        let lastPos = "";
        let lastSize = "";
        let fading = false;
        let lastStack = 0;
        const tick = (_t: Ticker) => {
          const w = app.screen.width;
          const h = app.screen.height;
          const size = `${w}x${h}`;
          if (size !== lastSize) {
            // Drehung oder Größenänderung: Grenzen neu, Karte deckt weiter den Bildschirm
            lastSize = size;
            clampView(world, w, h);
          }
          const sc = world.scale.x;
          if (sc !== lastScale) {
            const first = lastScale < 0;
            lastScale = sc;
            relayout(s);
            if (first) snap([s.pinnedStatic, s.pinnedMarkers]);
            fading = true;
            drawSelection(s.selection, sc, live.current.selected, live.current.harbors);
            s.graticule.redraw(sc);
            intelLayer.current?.rescale?.(sc, live.current.selected);
            // Hexraster erst in der Nahansicht und nur zart; in der Übersicht ganz aus
            s.grid.alpha = Math.max(0, Math.min(0.9, (sc - 0.3) * 1.6)); // Karte 2: Haarlinien in Rasterfarbe des Farbsatzes
            s.grid.visible = s.grid.alpha > 0.005;
            terrain.setOverview(sc);
            lastMove = 0;
          }
          const wasFading = fading;
          if (fading) fading = fade([s.pinnedStatic, s.pinnedMarkers], 0.14);
          const pos = `${world.x | 0},${world.y | 0},${sc},${size}`;
          const moved = pos !== lastPos;
          if (moved) {
            lastPos = pos;
            terrain.cull({ x0: -world.x / sc - 50, y0: -world.y / sc - 50, x1: (w - world.x) / sc + 50, y1: (h - world.y) / sc + 50 }); // Karte 2
            s.graticule.place(world, w, h);
            // Windrose klein unten rechts (über der Positionsanzeige, bündig mit der Knopfleiste darüber)
            const cs = 0.55;
            s.compass.scale.set(cs);
            s.compass.position.set(w - 31, h - 58);
            s.compass.visible = h > 360 && w > 300;
          }
          const now = performance.now();
          if (now - lastMove > 250) {
            lastMove = now;
            const mv = drawMovers(s, live.current);
            if (now - lastStack > 1000) {
              // Ruhige Karte: Stapel höchstens einmal je Sekunde neu (bewegte Verbände); nur bei Änderung neu layouten.
              lastStack = now;
              s.ents.ships = shipEntities(s, live.current.missions, live.current.focus);
              if (s.stacks.compute([...s.ents.markers, ...s.ents.events, ...s.ents.ships], sc, s.pinnedStatic)) {
                layout([s.pinnedStatic, s.pinnedMarkers], sc);
                fading = true;
              }
            }
            s.stacks.place(sc);
            intelLayer.current?.moving?.(mv.sights); // Nebel um die aktuellen Positionen der eigenen Verbände
            const hostEl = host.current;
            if (hostEl && hostEl.dataset.missionRoute !== String(mv.routePoints)) hostEl.dataset.missionRoute = String(mv.routePoints);
            if (hostEl && hostEl.dataset.missionEnds !== mv.ends) hostEl.dataset.missionEnds = mv.ends; // Prüfhilfe: Enden der Linien
            const wl = weatherLayer.current;
            if (wl) wl.update(serverNow(), sc);
          }
          loop.frame(moved || wasFading); // Karte 2: nur bei Bedarf zeichnen (map/render-loop.ts)
        };
        const loop = renderOnDemand(app, app.canvas);
        s.kick = loop.kick;
        cleanups.push(loop.dispose);
        app.ticker.add(tick);
        app.ticker.maxFPS = 40;
        cleanups.push(() => app.ticker.remove(tick));
        cleanups.push(attachGestures(app.canvas, world, (x, y) => {
          // Verbände liegen über den Feldern: zuerst das nächste Schiffssymbol oder ein Stapel im Tippradius.
          const sc = world.scale.x;
          const radius = Math.max(16 * pinScale(sc), 22 / sc);
          setPick(null);
          let best: { id: number; d: number } | null = null;
          for (const [key, ship] of s.ships) {
            if (!ship.visible) continue; // gestapelt
            const d = Math.hypot(ship.x - x, ship.y - y);
            if (d <= radius && (!best || d < best.d)) best = { id: Math.floor(key / 2), d };
          }
          const st = s.stacks.hit(x, y, radius, sc);
          if (st && (!best || st.d <= best.d)) {
            // Alle Einträge auf einem Feld: das Feld wählen (Infoblatt) und trotzdem die Liste am Stapel zeigen, damit
            // sichtbar bleibt, was dort liegt; sonst nur die Auswahlliste.
            const hexes = st.entries.map((e) => (e.missionId === undefined && !e.convoy && e.hex ? e.hex() : null));
            const h0 = hexes[0];
            if (h0 && hexes.every((h) => h && h.col === h0.col && h.row === h0.row)) onSelectRef.current(h0);
            setPick({ entries: st.entries, x: st.at.x * sc + world.x, y: st.at.y * sc + world.y, w: app.screen.width, h: app.screen.height });
            return;
          }
          if (best && onMissionRef.current) {
            onMissionRef.current(best.id);
            return;
          }
          const h = tappedHex(s, x, y, radius);
          if (inGrid(h.col, h.row)) onSelectRef.current(h);
        }));
        cleanups.push(installViewHook(app, world, {
          markers: () => s.markerHexes.map((m) => ({ ...m })),
          ships: () => [...s.ships].map(([key, c]) => ({ key, x: c.x, y: c.y, visible: c.visible })),
          stacks: () => s.stacks.probe(),
        })); // nur Entwicklung/E2E: Karte per Skript ausrichten, Zeichen und Verbände abfragen
        setReady(true);
      });
    return () => {
      destroyed = true;
      for (const c of cleanups) c();
      if (scene.current) { scene.current.app.destroy(true, { children: true }); scene.current = null; }
    };
  }, []);

  useEffect(() => { scene.current?.kick(); }); // jede neue Darstellung (Daten, Auswahl, Ebenen) sofort zeichnen

  // Zentrieren
  const centerKey = center ? `${center.col},${center.row},${recenter ?? 0}` : `none,${recenter ?? 0}`;
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s) return;
    const w = s.app.screen.width;
    const h = s.app.screen.height;
    const b = MAP_BOUNDS;
    const target = center ? hexCenterXY(center.col, center.row) : { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    const scale = clampScale(center ? (zoom ?? 0.35) : minScale(w, h), w, h);
    s.world.scale.set(scale);
    s.world.position.set(w / 2 - target.x * scale, h / 2 - target.y * scale);
    clampView(s.world, w, h);
  }, [ready, centerKey]);

  // Freie Felder im Auswahlmodus
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s) return;
    s.free.clear();
    if (!selectMode || !free) return;
    for (const key of free) {
      const [col, row] = key.split(",").map(Number);
      const { x, y } = hexCenterXY(col, row);
      // Freie Küste deutlich: kräftige Füllung und Rand, auch bei kleinem Zoom erkennbar.
      s.free.poly(hexPoints(x, y, HEX_SIZE_KM * 0.82)).fill({ color: SEE, alpha: 0.28 });
      s.free.poly(hexPoints(x, y, HEX_SIZE_KM * 0.82));
    }
    s.free.stroke({ color: SEE, width: 3, alpha: 1 });
  }, [ready, selectMode, free]);

  // Symbole für Stützpunkte, Nester, Wracks (map/markers.ts); Einheiten für die Stapel.
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s) return;
    s.ents.markers = buildMarkers(s, data);
    relayout(s);
    snap([s.pinnedMarkers]);
  }, [ready, data]);

  // Weltereignisse: nach den Symbolen (die pinnedMarkers neu anlegen) eigene Ebene neu aufbauen.
  const eventLayer = useRef<{ root: Container; pinned: Pinned[] } | null>(null);
  const minute = useNow(60000); // Schilder mit Restzeit („Blockade · 2 h 05 min“) minütlich neu
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s) return;
    const old = eventLayer.current;
    if (old) {
      s.pinnedMarkers = s.pinnedMarkers.filter((p) => !old.pinned.includes(p));
      old.root.destroy({ children: true });
      eventLayer.current = null;
      s.ents.events = [];
    }
    const posts = data.posts ?? []; // Lagebild Stufe 2: Radarposten
    if ((!events || events.length === 0) && !naval && !fields && data.fleets.length === 0 && posts.length === 0) return;
    const layer = buildWorldEventLayer(events ?? [], serverNow());
    if (data.fleets.length > 0) { const fl = buildFleetLayer(data.fleets); layer.root.addChild(fl.root); layer.pinned.push(...fl.pinned); } // Lagebild: fremde Verbände
    if (posts.length > 0) { const pl = buildPostLayer(posts); layer.root.addChild(pl.root); layer.pinned.push(...pl.pinned); } // Lagebild Stufe 2
    if (naval) { const nl = buildNavalLayer(naval, serverNow()); layer.root.addChild(nl.root); layer.pinned.push(...nl.pinned); } // See
    if (fields) { const fl = buildFieldLayer(fields.list, fields.linkKm); layer.root.addChild(fl.root); layer.pinned.push(...fl.pinned); } // Felder
    s.world.addChildAt(layer.root, s.world.getChildIndex(s.markerLayer));
    // Weltereignisse immer sichtbar und vorrangig: Zeichen und Schilder belegen Platz vor allen Namen.
    for (const p of layer.pinned as Pinned[]) {
      p.floor = 0.5;
      p.prio = PRIO.always;
      p.min = undefined;
    }
    s.pinnedMarkers.push(...layer.pinned);
    s.ents.events = [...new Set(layer.pinned.map((p) => (p as { ent?: StackEntity }).ent).filter((e): e is StackEntity => !!e))];
    eventLayer.current = layer;
    relayout(s);
    snap([s.pinnedMarkers]);
  }, [ready, data, events, naval, fields, minute]);

  // Lagebild: Kartennebel und Sensorgrenzen unter Routen und Zeichen; endet am Kartenrahmen (normale Maske).
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s || !data.intel) return;
    const layer = buildIntelLayer(data.intel as MapIntel, mapClip, props.showSensors !== false, new Set(followedKey ? followedKey.split(",").map(Number) : []));
    s.world.addChildAt(layer, s.world.getChildIndex(s.free));
    layer.rescale?.(s.world.scale.x, live.current.selected);
    intelLayer.current = layer;
    return () => { intelLayer.current = null; layer.destroy({ children: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, intelKey, props.showSensors, followedKey]);

  // Lagebild Stufe 2: Wegpunkte und Ziele der Planung über den Routen (endet am Kartenrahmen).
  const marksKey = JSON.stringify(props.marks ?? null);
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s || !props.marks || props.marks.list.length === 0) return;
    const layer = buildMarkLayer(props.marks.list, props.marks.loop, mapClip);
    s.world.addChildAt(layer, s.world.getChildIndex(s.markerLayer));
    return () => { layer.destroy({ children: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, marksKey]);

  // Seewege: Route der Planung unter den Zeichen (endet am Kartenrahmen).
  const routeKey = JSON.stringify(props.plannedRoute?.hexes ?? null);
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s || !props.plannedRoute || props.plannedRoute.hexes.length < 2) return;
    const layer = buildRouteLayer(props.plannedRoute.hexes, mapClip);
    layer.label = "geplante-route";
    s.world.addChildAt(layer, s.world.getChildIndex(s.markerLayer));
    return () => { layer.destroy({ children: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, routeKey]);

  // Wetterschicht unter den Zeichen (an- und abschaltbar).
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s || !weather) return;
    const layer = buildWeatherLayer(weather);
    s.world.addChildAt(layer.root, s.world.getChildIndex(s.routes));
    // Wetter (Fronten, Tiefs, Wolken) nur innerhalb der Karte zeichnen.
    const clip = mapClip();
    s.world.addChild(clip);
    layer.root.mask = clip;
    layer.update(serverNow(), s.world.scale.x);
    weatherLayer.current = layer;
    return () => {
      weatherLayer.current = null;
      layer.root.mask = null;
      clip.destroy();
      layer.root.destroy({ children: true });
    };
  }, [ready, weather]);

  // Auswahl
  useEffect(() => {
    const s = scene.current;
    if (!ready || !s) return;
    drawSelection(s.selection, s.world.scale.x, selected, live.current.harbors);
    intelLayer.current?.rescale?.(s.world.scale.x, selected); // Reichweiten nur für das Ausgewählte
  }, [ready, selected, harbors?.active?.col, harbors?.active?.row, harbors?.rangeKm, harbors?.multi]);

  const zoomBy = (f: number) => {
    const s = scene.current;
    if (!s) return;
    const { width: w, height: h } = s.app.screen;
    zoomAround(s.world, { x: w / 2, y: h / 2 }, s.world.scale.x * f, w, h);
  };
  return (
    <div className="w-full h-full relative">
      <div ref={host} className="w-full h-full overflow-hidden select-none" data-planned-route={props.plannedRoute?.hexes.length ?? 0} />
      {/* Eine schmale Knopfleiste am rechten Rand (44 px): Zoom und die Knöpfe des Bildschirms (map/MapControls.tsx). */}
      <MapToolbar onZoom={zoomBy}>{props.controls}</MapToolbar>
      <StackList pick={pick} onClose={() => setPick(null)} onPick={(e: StackEntry) => {
        setPick(null);
        if (e.missionId !== undefined) onMissionRef.current?.(e.missionId);
        else if (e.hex) onSelectRef.current(e.hex());
      }} />
    </div>
  );
}
