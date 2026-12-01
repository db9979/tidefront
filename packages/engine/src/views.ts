// Lesemodelle für die Oberfläche. Lesen verarbeitet zuerst fällige Ereignisse des eigenen Stützpunkts.
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import {
  aircraftSlots,
  aircraftSlotsUsed,
  bunkerProtection,
  combineModifiers,
  commandPoints,
  isNestRespawned,
  maxAllowedLevel,
  missingRequirement,
  activeSatellites,
  missionSlots,
  planMission,
  plannedLevel,
  productionRates,
  protectionStatus,
  radarWarningMinutes,
  settle,
  storageCapacity,
  storageFullTimes, colonyUpkeepPerHour, // Lager voll (echte Fortschreibung), Kolonie-Unterhalt
  trainingSecondsPerUnit,
  upgradeCost,
  upgradeSeconds,
  nightShieldWindow,
  market as marketCore,
  type BaseState,
  type Modifiers,
  type Counts,
  type Mission,
  type ResourceMap,
} from "@tidefront/game-core";
import { catchUpView } from "./catch-up.ts"; // Aufholhilfe
import { hexCenter, hexDistanceKm, nearestTradePortBySea } from "@tidefront/world";
import { tables, type DbOrTx } from "@tidefront/db";
import { balance, marketBalance, GameError, type Engine } from "./context.ts";
import { processDueForBase } from "./events.ts";
import { activeMissionCount, ADMIRAL_RETURN_TYPE, basesOfPlayer, homeBaseOf, ownBase, type BaseRow } from "./store.ts";
import { loadMarket, targetAt, type LaunchInput } from "./commands.ts";
import { effectiveMarketRefs, marketRefs } from "./market-news.ts";
import { reservedNext24h } from "./contracts-core.ts"; // Lieferverträge: Vormerkung im Tageslimit
// Weltereignisse: Vorschau einer Mission gegen ein Ereignis.
import { previewAgainstEvent } from "./world-events-missions.ts";
import { modifierBreakdown, modsOf } from "./modifiers.ts";
import { veteranView } from "./veterans.ts";
import { withLuckFactors } from "./battle-stats.ts";
import { hideOpponentSetup, opponentIsPlayer } from "./report-sim-view.ts"; // Bericht → Kampfsimulator
import { researchView } from "./research.ts";
import { diplomacyBlock } from "./alliance-core.ts";
import { intelView } from "./espionage.ts";
import { gridView, missionWeather, withArrival } from "./weather.ts";
import { detectIncoming } from "./radar.ts";
import { admiralPreviewMods } from "./admirals-core.ts"; // Admirale
// Allianz-Ops: Stationierung (Vorschau, Gäste im Hafen) und gemeinsame Berichte der Sammelangriffe
import { STATION_TYPE, stationPreview, stationedView } from "./alliance-ops-station.ts";
import { sharedReportIds } from "./alliance-ops-view.ts";
import { isNavalInput, previewNaval } from "./naval.ts"; // See: Minen/Blockade/Konvoi
import { previewField } from "./fields-missions.ts"; // Felder
import { isExpansionType, OWN_BASE_TARGET, previewExpansion } from "./expansion.ts"; // Mehrere Häfen
import { homeStorageCapacity, maxHarborLevelOf, settledHome } from "./player-wide.ts"; // Mehrere Häfen: spielerweit
import { mapViewFor } from "./intel-map.ts"; // Lagebild: Karte nach Sicht
import { nestKnown } from "./intel-query.ts"; // Lagebild
import { intelMissionInfo } from "./intel-route.ts"; // Lagebild Stufe 2
import { recentMarketConvoyValue } from "./market-convoy.ts"; // v1.35: Börsenkonvois der letzten 4 h
import { withEscortKm } from "./trade-routes.ts"; // TST-02: Geleitstrecke in Buchungsrichtung
import { balanceNow } from "./politik-core.ts"; // Weltpolitik: wirksame Gebühr und Tageslimit

/**
 * Ist ein feindlicher Verband auf dem Anmarsch und schon vom Radar erfasst? (Radar mit `mods`, Tarnung je Verband;
 * einmal erkannt bleibt erkannt, radar.ts.)
 */
export async function incomingDetected(tx: DbOrTx, baseId: number, state: BaseState, nowMs: number, mods?: Modifiers): Promise<boolean> {
  const warn = radarWarningMinutes(state, balance, mods);
  const rows = await tx
    .select({ id: tables.mission.id, arriveAt: tables.mission.arriveAt, plan: tables.mission.plan })
    .from(tables.mission)
    .where(and(
      eq(tables.mission.targetKind, "base"),
      eq(tables.mission.targetId, baseId),
      eq(tables.mission.status, "outbound"),
      inArray(tables.mission.type, ["ueberfall", "kartell"]),
    ));
  return (await detectIncoming(tx, rows, nowMs, warn)).length > 0;
}

/**
 * Mehrere Häfen: Kurzliste aller eigenen Häfen für die Hafenwahl. underAttack: ein vom Radar erfasster
 * feindlicher Verband ist unterwegs (für den angezeigten Hafen aus `seenAttack`, sonst je Hafen geprüft).
 */
async function basesList(db: DbOrTx, rows: BaseRow[], shownId: number, seenAttack: boolean, nowMs: number) {
  return Promise.all(rows.map(async (b) => ({
    id: b.id,
    name: b.name,
    col: b.col,
    row: b.row,
    isHome: b.isHome,
    underAttack: b.id === shownId ? seenAttack : await incomingDetected(db, b.id, b.state, nowMs, await modsOf(db, b, nowMs)),
  })));
}

/** Hafenansicht; baseId wählt einen eigenen Hafen (fremd/unbekannt → GameError "no_base"), sonst Heimathafen. */
export async function baseView(engine: Engine, playerId: number, baseId?: number) {
  const nowMs = Date.now();
  if (baseId === undefined && !(await homeBaseOf(engine.db, playerId))) return { serverNow: nowMs, base: null };
  const own = await ownBase(engine.db, playerId, baseId);
  await processDueForBase(engine, own.id, nowMs);
  const row = await ownBase(engine.db, playerId, own.id);
  const { total: mods, sources: modSources } = await modifierBreakdown(engine.db, row, nowMs);
  const s = settle(row.state, nowMs, balance, mods);
  const rates = productionRates(s, balance, mods);
  const buildings = Object.keys(balance.buildings).map((id) => {
    const level = s.buildings[id] ?? 0;
    // Nächster Ausbau baut auf der geplanten Stufe auf (eingereihte Aufträge zählen mit).
    const planned = plannedLevel(s, id);
    return {
      id,
      level,
      planned,
      maxAllowed: maxAllowedLevel(s, id, balance),
      /** Fehlende Voraussetzung (v1.23, z. B. Startrampe: Radarstation 6), sonst null. */
      requires: missingRequirement(s, id, balance),
      cost: planned < balance.building.maxLevel ? upgradeCost(id, planned, balance) : null,
      seconds: planned < balance.building.maxLevel ? upgradeSeconds(id, planned, balance, mods) : null,
    };
  });
  const units = Object.entries(balance.units).map(([id, def]) => {
    const lvl = s.buildings[def.builtIn ?? ""] ?? 0;
    return {
      id,
      home: s.units[id] ?? 0,
      away: s.unitsAway[id] ?? 0,
      builtIn: def.builtIn ?? "",
      secondsEach: lvl >= 1 ? trainingSecondsPerUnit(id, lvl, balance, mods) : null,
    };
  });
  const missions = await engine.db
    .select()
    .from(tables.mission)
    .where(and(eq(tables.mission.baseId, own.id), inArray(tables.mission.status, ["outbound", "returning", "staged", "stationed", "holding"]))) // Allianz-Ops
    .orderBy(tables.mission.arriveAt);
  // Mehrere Häfen: eigene Verlegungen (Zielart own_base) erscheinen hier ebenfalls, gekennzeichnet als eigen.
  const incomingRows = await engine.db
    .select()
    .from(tables.mission)
    .where(and(
      or(eq(tables.mission.targetKind, "base"), and(eq(tables.mission.targetKind, OWN_BASE_TARGET), eq(tables.mission.playerId, playerId))),
      eq(tables.mission.targetId, own.id),
      eq(tables.mission.status, "outbound"),
    ));
  const warn = radarWarningMinutes(s, balance, mods);
  // Absender nur bei Transporten und eigenen Verlegungen (Angreifer bleiben bis zum Kampf unbekannt).
  const friendly = (m: (typeof incomingRows)[number]) => m.type === "transport" || m.targetKind === OWN_BASE_TARGET;
  const senderIds = incomingRows.filter((m) => friendly(m) && m.baseId !== null).map((m) => m.baseId!);
  const senders = senderIds.length
    ? new Map((await engine.db.select({ id: tables.base.id, name: tables.base.name }).from(tables.base).where(inArray(tables.base.id, senderIds))).map((r) => [r.id, r.name]))
    : new Map<number, string>();
  // Spionageaufträge bleiben unsichtbar (kein Radar); Angriffe ab Erkennung (einmal erkannt bleibt erkannt).
  const attacks = incomingRows.filter((m) => m.type !== "spionage" && !friendly(m));
  const seen = new Set((await detectIncoming(engine.db, attacks, nowMs, warn)).map((m) => m.id));
  const incoming = incomingRows
    .filter((m) => friendly(m) || seen.has(m.id))
    .map((m) => {
      /** Eigene Verlegung oder eigener Transport aus einem anderen Hafen (keine Angriffswarnung). */
      const mine = m.playerId === playerId;
      return {
        id: m.id,
        type: m.type,
        arriveAtMs: m.arriveAt.getTime(),
        units: m.type === "kartell" || mine ? ((m.plan as { units: Counts }).units) : null,
        from: friendly(m) && m.baseId !== null ? senders.get(m.baseId) ?? null : null,
        own: mine,
        cargo: mine ? ((m.plan as Mission).cargo ?? null) : null,
      };
    });
  const deliveries = await engine.db
    .select()
    .from(tables.delivery)
    .where(and(eq(tables.delivery.baseId, own.id), eq(tables.delivery.status, "underway")));
  const [p] = await engine.db.select({ trader: tables.player.trader }).from(tables.player).where(eq(tables.player.id, playerId));
  const status = protectionStatus(s.protection, nowMs, balance);
  const all = await basesOfPlayer(engine.db, playerId);
  const harborLevel = maxHarborLevelOf(all, { id: own.id, state: s });
  // Forschung ist spielerweit und liegt im Heimathafen: Kolonien zeigen dessen Stand.
  const home = own.isHome ? null : await settledHome(engine.db, playerId, nowMs);
  return {
    serverNow: nowMs,
    base: {
      id: own.id,
      name: own.name,
      col: own.col,
      row: own.row,
      /** Mehrere Häfen: dieser Hafen ist der Heimathafen. */
      isHome: own.isHome,
      /** Mehrere Häfen: alle eigenen Häfen (nach ID) für die Hafenwahl. */
      bases: await basesList(engine.db, all, own.id, attacks.some((m) => seen.has(m.id)), nowMs),
      resources: s.resources,
      capacity: storageCapacity(s, balance, mods),
      rates: rates.perHour,
      /** Anteil der Gebäude an der Produktion (nach Strom und Modifikatoren), für das Ressourcen-Infoblatt. */
      buildingRates: rates.buildingPerHour,
      power: { supply: rates.powerSupply, demand: rates.powerDemand, factor: rates.powerFactor },
      /** Stromnetz und Wetter am Hafen (v1.6): Augenblick, Kurve über 24 h, Mangelwarnung. */
      grid: gridView(s, nowMs, mods),
      upkeepPerHour: rates.upkeepPerHour,
      /** Je Rohstoff: wann er die Lagergrenze erreicht (echte Fortschreibung über 48 h, nicht die Rate dieses Augenblicks). */
      storageFullAt: storageFullTimes(s, nowMs, nowMs + 48 * 3_600_000, balance, mods),
      /** Kolonie-Unterhalt je Stunde (Ressourcenblatt: getrennt vom Kraftwerk-Treibstoff). */
      colonyUpkeepPerHour: colonyUpkeepPerHour(s, rates.buildingPerHour, balance),
      versorgungsmangel: s.versorgungsmangel,
      buildings,
      buildQueue: s.buildQueue,
      buildQueueSlots: balance.building.queueSlots,
      /** Aufholhilfe: Baugutschrift (Bestand, Bonus, Herkunft); null ohne Konto. */
      catchUp: catchUpView(s),
      trainingQueue: s.trainingQueue,
      units,
      defenses: Object.keys(balance.defenses).map((id) => ({ id, count: s.defenses[id] ?? 0 })),
      commandPoints: commandPoints(s, balance),
      missionSlots: missionSlots(s, balance),
      activeMissions: missions.filter((m) => m.type !== ADMIRAL_RETURN_TYPE).length, // Felder: Admiral allein heim belegt keinen Platz
      aircraftSlots: { used: aircraftSlotsUsed(s, balance), total: aircraftSlots(s, balance) },
      bunkerProtection: bunkerProtection(s, balance, mods),
      radarWarningMinutes: warn,
      protection: {
        ...s.protection,
        status: status.reason,
        nightWindow: nightShieldWindow(s.protection, nowMs, balance),
      },
      market: {
        // Mehrere Häfen: Börse spielerweit nach der höchsten Hafenkommandantur.
        unlocked: harborLevel >= (balance.buildings.hafenkommandantur.marketFromLevel ?? 3),
        creditLimit: (balance.buildings.hafenkommandantur.creditLimitPerLevel ?? 0) * harborLevel,
        credits: (p?.trader as { credits: number } | undefined)?.credits ?? 0,
        // Seewege: Entfernung über Wasser (Lieferzeit); escortKm = Geleitfahrt Hafen → Handelshafen wie gebucht (TST-02).
        port: withEscortKm(own, nearestTradePortBySea(own)),
        recentConvoyValue: await recentMarketConvoyValue(engine.db, playerId, nowMs), // v1.35: zählt beim Kartellrisiko mit
      },
      missions: missions.map((m) => ({
        id: m.id,
        type: m.type,
        status: m.status,
        target: { kind: m.targetKind, col: m.targetCol, row: m.targetRow },
        units: (m.plan as Mission).units,
        arriveAtMs: m.arriveAt.getTime(),
        returnAtMs: m.returnAt?.getTime() ?? (m.plan as Mission).returnAtMs,
        departAtMs: (m.plan as Mission).departAtMs,
        recalled: (m.plan as Mission).recalledAtMs !== undefined,
        returning: m.returning as Counts | null,
        cargoHome: m.cargoHome as ResourceMap | null,
        reportId: m.reportId,
        spy: (m.plan as { spy?: { kind: string; building?: string } }).spy ?? null,
        allianceRaidId: (m.plan as { allianceRaidId?: number }).allianceRaidId ?? null, // Allianz-Ops
        ...intelMissionInfo(m.plan), // Lagebild Stufe 2: Patrouille (Wegpunkte, Station), Kampagne (Ziele)
      })),
      incoming,
      deliveries: deliveries.map((d) => ({ id: d.id, resource: d.resource, qty: d.qty, arriveAtMs: d.arriveAt.getTime() })),
      /** Alle wirksamen Modifikatoren (Forschung und weitere Quellen) für Info-Blätter. */
      modifiers: mods,
      /** Dieselben Modifikatoren nach Quelle getrennt (Forschung, Veteranen, …) für die Wertaufschlüsselung. */
      modifierSources: modSources.filter((x) => Object.keys(x.mods).length > 0),
      veterans: veteranView(s),
      research: home ? researchView(home.state, home.mods) : researchView(s, mods),
      intel: intelView(s, mods, nowMs),
      /** Lagebild Stufe 3: von hier gestartete Satelliten (Startrampe: Licht und Dampf). */
      satellites: activeSatellites(s, nowMs).map((x) => ({ id: x.id, type: x.type, launchedAtMs: x.launchedAtMs, expiresAtMs: x.expiresAtMs })),
      /** Allianz-Ops: fremde Verbände im eigenen Hafen (stationiert oder anfahrend). */
      stationed: await stationedView(engine.db, own.id),
    },
  };
}

/** Karte: Häfen, Nester, Wracks, fremde Verbände – nach Sicht gefiltert (Lagebild, intel-map.ts). */
export async function mapView(engine: Engine, playerId: number) {
  return mapViewFor(engine.db, playerId, Date.now());
}

/** Vorschau einer Mission ohne Änderung: Entfernung, Reisezeit, Treibstoff, Ablehnungsgrund. */
export async function missionPreview(
  engine: Engine,
  playerId: number,
  input: LaunchInput,
) {
  const nowMs = Date.now();
  // Mehrere Häfen: Ausgangshafen input.baseId (Besitz geprüft), sonst Heimathafen.
  const own = await ownBase(engine.db, playerId, input.baseId).catch((e: unknown) => { if (e instanceof GameError) return null; throw e; });
  if (!own) return { ok: false as const, code: "no_base" };
  if (isExpansionType(input.type)) return previewExpansion(engine.db, playerId, own, input, nowMs); // Gründung/Verlegung
  if (input.fieldId !== undefined) return previewField(engine.db, playerId, own, { ...input, fieldId: input.fieldId }, nowMs); // Felder
  if (input.eventId !== undefined) return previewAgainstEvent(engine.db, playerId, own, { ...input, eventId: input.eventId }, nowMs);
  if (input.type === STATION_TYPE) return stationPreview(engine.db, playerId, own, input, nowMs); // Allianz-Ops
  if (isNavalInput(input)) return previewNaval(engine.db, playerId, own, input, nowMs); // See: Minen/Blockade/Konvoi
  const target = await targetAt(engine.db as never, input.col, input.row);
  const distanceKm = hexDistanceKm(own, input);
  if (!target) return { ok: false as const, code: "no_target", distanceKm };
  // Dieselben Ablehnungen wie launchMission, schon in der Vorschau (Planung zeigt den Grund).
  if (target.kind === "base" && target.playerId === playerId && (input.type !== "transport" || target.id === own.id)) return { ok: false as const, code: "own_base", distanceKm }; // Transport in eigenen Hafen erlaubt
  if (input.type === "ueberfall" && target.kind === "base" && target.playerId !== null) {
    const d = await diplomacyBlock(engine.db, playerId, target.playerId, nowMs);
    if (d) return { ok: false as const, code: d, distanceKm };
  }
  if (input.type === "transport" && target.kind !== "base") return { ok: false as const, code: "transport_needs_base", distanceKm };
  // Lagebild: „verlassen“ nur, wenn der Spieler das Nest kennt (sonst ein Risiko, keine Auskunft).
  if (input.type === "ueberfall" && target.kind === "nest" && target.defeatedAt && !isNestRespawned(target.defeatedAt.getTime(), nowMs, balance, target.level) && (await nestKnown(engine.db, playerId, target.id, nowMs))) {
    return { ok: false as const, code: "nest_empty", distanceKm };
  }
  const mods = combineModifiers(await modsOf(engine.db, own, nowMs), await admiralPreviewMods(engine.db, playerId, input.admiralId)); // Admirale
  const weather = missionWeather(own.col, own.row, input.col, input.row, nowMs);
  const r = planMission(
    settle(own.state, nowMs, balance, mods),
    {
      type: input.type,
      units: input.units,
      origin: hexCenter(own.col, own.row),
      target: hexCenter(input.col, input.row),
      activeMissions: await activeMissionCount(engine.db, own.id),
      cargo: input.cargo,
      targetProtection: target.kind === "base" ? target.state!.protection : undefined,
      weather,
      sightRecon: true, // Aufklärung auf Sicht
    },
    nowMs,
    balance,
    mods,
  );
  if (!r.ok) return { ok: false as const, code: r.code, distanceKm, weather };
  return {
    ok: true as const,
    distanceKm,
    travelSeconds: r.mission.travelSeconds,
    route: r.mission.route ?? null, // Seewege: Wegpunkte und Länge (Planungskarte, Weglänge)
    sightTurn: r.mission.sightTurn ?? null, // Aufklärung auf Sicht: Wendepunkt (Planungskarte)
    fuelCost: r.mission.fuelCost, rationCost: r.mission.rationCost ?? 0,
    arriveAtMs: r.mission.arriveAtMs,
    returnAtMs: r.mission.returnAtMs,
    target: { kind: target.kind, own: target.playerId === playerId },
    weather: withArrival(weather, input.col, input.row, r.mission.arriveAtMs, nowMs, own.state),
    weatherFactor: r.mission.weather?.shipFactor ?? 1,
  };
}

export async function reportList(engine: Engine, playerId: number) {
  const shared = await sharedReportIds(engine.db, playerId); // Allianz-Ops: gemeinsame Berichte der Sammelangriffe
  const rows = await engine.db
    .select({
      id: tables.battleReport.id,
      kind: tables.battleReport.kind,
      title: tables.battleReport.title,
      winner: tables.battleReport.winner,
      attackerPlayerId: tables.battleReport.attackerPlayerId,
      createdAt: tables.battleReport.createdAt,
      from: sql<string | null>`coalesce(${tables.battleReport.report}->>'from', ${tables.battleReport.report}->'spy'->>'from')`,
    })
    .from(tables.battleReport)
    .where(or(eq(tables.battleReport.attackerPlayerId, playerId), eq(tables.battleReport.defenderPlayerId, playerId), shared.length ? inArray(tables.battleReport.id, shared) : undefined))
    .orderBy(desc(tables.battleReport.createdAt))
    .limit(100);
  return rows.map((r) => {
    const role = shared.includes(r.id) ? "attacker" : reportRole(r.kind, r.attackerPlayerId, playerId);
    return {
      id: r.id,
      kind: r.kind,
      // Empfänger einer Lieferung sieht den Absender statt des eigenen Hafens.
      title: reportTitle(r.kind, role, r.title, r.from),
      atMs: r.createdAt.getTime(),
      role,
      won: r.winner === null ? null : (r.winner === "attacker") === (role === "attacker"),
    };
  });
}

/** Titel aus Sicht des Lesers: Lieferung mit Absender, enttarnter fremder Spion mit Absender. */
function reportTitle(kind: string, role: string, title: string, from: string | null): string {
  if (role === "recipient") return `Lieferung von ${from ?? "?"}`;
  if (kind === "spionage" && role === "defender") return `Fremder Spion enttarnt – Absender ${from ?? "?"}`;
  return title;
}

/** Rolle des Lesers: eigene Mission, angegriffener Hafen oder Empfänger einer Lieferung. */
export function reportRole(kind: string, attackerPlayerId: number | null, playerId: number): "attacker" | "defender" | "recipient" {
  if (attackerPlayerId === playerId) return "attacker";
  return kind === "transport" ? "recipient" : "defender";
}

export async function reportGet(engine: Engine, playerId: number, id: number) {
  const shared = await sharedReportIds(engine.db, playerId, id); // Allianz-Ops
  const [r] = await engine.db
    .select()
    .from(tables.battleReport)
    .where(and(
      eq(tables.battleReport.id, id),
      or(eq(tables.battleReport.attackerPlayerId, playerId), eq(tables.battleReport.defenderPlayerId, playerId), shared.length ? inArray(tables.battleReport.id, shared) : undefined),
    ));
  if (!r) return null;
  const role = shared.includes(r.id) ? "attacker" : reportRole(r.kind, r.attackerPlayerId, playerId);
  return {
    id: r.id,
    kind: r.kind,
    title: reportTitle(r.kind, role, r.title, (r.report as { spy?: { from?: string }; from?: string }).spy?.from ?? (r.report as { from?: string }).from ?? null),
    atMs: r.createdAt.getTime(),
    role,
    winner: r.winner,
    seed: r.seed,
    balanceVersion: r.balanceVersion,
    // Kampfberichte mit Würfen (v1.4) erhalten je Phase den Würfelfaktor für die Anzeige.
    // Kampfsimulator: Modifikatoren eines Spieler-Gegners bleiben geheim (report-sim-view.ts).
    data: hideOpponentSetup(withLuckFactors(r.report as Record<string, unknown>), role, opponentIsPlayer(r, role, playerId)),
    opponentIsPlayer: opponentIsPlayer(r, role, playerId),
  };
}

export async function marketView(engine: Engine, playerId: number, baseId?: number) {
  const nowMs = Date.now();
  const m = await engine.db.transaction((tx) => loadMarket(tx));
  // Marktnachrichten: Kurs und Richtwert beziehen sich auf den effektiven Richtwert.
  const refs = await marketRefs(engine.db, nowMs);
  const [p] = await engine.db.select({ trader: tables.player.trader }).from(tables.player).where(eq(tables.player.id, playerId));
  const trader = p?.trader as Omit<marketCore.TraderState, "stock">;
  // Mehrere Häfen: Tageslimit spielerweit nach dem Lager des Heimathafens; fremde baseId → "no_base".
  if (baseId !== undefined) await ownBase(engine.db, playerId, baseId);
  const cap = await homeStorageCapacity(engine.db, playerId, nowMs);
  // Handelslimit: gleitendes 24-h-Fenster (window.ts); alte Zustände (Kalendertag) werden dabei überführt.
  const window = trader ? marketCore.tradeWindow(trader, nowMs) : [];
  const reserved = await reservedNext24h(engine.db, playerId, nowMs); // Lieferverträge
  const eff = await balanceNow(engine.db, nowMs); // Weltpolitik: Gezeit und Beschlüsse
  return {
    serverNow: nowMs,
    resources: balance.resources.map((r) => {
      const st = m[r as marketCore.ResourceId];
      return {
        id: r,
        price: st ? marketCore.currentPrice(st, r as marketCore.ResourceId, marketBalance, nowMs, refs.refs) : refs.refs[r],
        /** Effektiver Richtwert (mit Marktnachrichten); baseRef = Grundrichtwert aus balance.json. */
        ref: refs.refs[r],
        baseRef: balance.market.refPrice[r],
        haltedUntilMs: st?.haltedUntilMs ?? 0,
        history: st?.history ?? [],
        dailyUsed: marketCore.tradedInWindow({ tradeHours: window }, r as marketCore.ResourceId, nowMs),
        dailyLimit: Math.floor(eff.market.dailyLimitShareOfStorage * cap),
        /** Lieferverträge: für Vertragslieferungen der nächsten 24 h vorgemerkt (freier Rahmen = Limit − Umsatz − Vormerkung). */
        dailyReserved: reserved[r] ?? 0,
        /** Wann (ms) wie viel des Limits wieder frei wird, aufsteigend (Fächer je volle Stunde, 24 h nach Beginn). */
        dailyReleases: marketCore.windowReleases({ tradeHours: window }, r as marketCore.ResourceId, nowMs),
      };
    }),
    credits: trader?.credits ?? 0,
    fee: eff.market.fee,
    /** Weltpolitik: Grundgebühr ohne Gezeit/Beschluss (für „Gebühr 6 % gilt bis …“). */
    baseFee: balance.market.fee,
  };
}

export async function marketQuote(engine: Engine, req: { side: "buy" | "sell"; resource: string; qty: number }) {
  const nowMs = Date.now();
  const m = await engine.db.transaction((tx) => loadMarket(tx));
  return marketCore.quote(m, req as never, (await balanceNow(engine.db, nowMs)) as unknown as marketCore.MarketBalance, nowMs, await effectiveMarketRefs(engine.db, nowMs));
}

export async function missionsCount(engine: Engine, baseId: number) {
  return activeMissionCount(engine.db, baseId);
}
