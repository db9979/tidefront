// Spielwissen für die Oberfläche: Beschreibungen, Wirkung je Stufe, Rolle der Einheiten.
import type { Balance } from "./trpc.ts";
import { fmtNum, label as nameOf } from "./names.ts";
import { commandPointsAt } from "@tidefront/game-core";

export const BUILDING_TEXT: Record<string, { kurz: string; lang: string }> = {
  kommandozentrale: {
    kurz: "Herz des Hafens",
    lang: "Gibt Kommandopunkte – sie begrenzen, wie groß ein Verband sein darf. Kein anderes Gebäude darf mehr als {cap} Stufen über der Kommandozentrale liegen.",
  },
  stahlwerk: { kurz: "Produziert Stahl", lang: "Stahl braucht fast alles: Gebäude, Schiffe, Panzer. Verbraucht Strom." },
  raffinerie: { kurz: "Produziert Treibstoff", lang: "Treibstoff kosten vor allem Missionen (Hin- und Rückweg werden beim Auslaufen bezahlt). Verbraucht Strom." },
  chipfabrik: { kurz: "Produziert Elektronik", lang: "Elektronik brauchen Flugzeuge, Radar und Anlagen. Verbraucht viel Strom." },
  versorgungshof: { kurz: "Produziert Proviant", lang: "Jede Einheit isst Proviant. Fällt der Proviant auf 0 und verbrauchst du mehr, als du erzeugst, herrscht Versorgungsmangel: keine Einheiten ausbilden (Anlagen gehen weiter), Angriff −20 %." },
  kraftwerk: { kurz: "Liefert Strom, verbrennt Treibstoff", lang: "Verlässlicher Strom bei jedem Wetter, verbraucht aber {kwFuel} Treibstoff je Stunde und Stufe. Ist kein Treibstoff mehr da, verbrennt es nur, was nachkommt – dann tragen Wind, Sonne und Speicher die Last. Reicht der Strom nicht, wird nach fester Rangfolge versorgt: Radar, Produktion, Ausbildung, Forschung." },
  windpark: { kurz: "Strom aus Wind", lang: "Liefert bis zu {windMax} Strom je Stufe, im Verhältnis zum Wind am Hafen – ohne Treibstoff. Bei Orkan (Wind über {windCut} %) schalten die Anlagen ab. Lohnt sich vor allem im Norden: Nordsee, Nordatlantik, Skandinavien." },
  solarfeld: { kurz: "Strom aus Sonne", lang: "Liefert bis zu {solarMax} Strom je Stufe, im Verhältnis zum Sonnenstand; Wolken kosten bis zu {cloudLoss} %. Nachts liefert es nichts. Lohnt sich vor allem im Süden: Mittelmeer und Nordafrika." },
  speicherwerk: { kurz: "Puffert Strom", lang: "Speichert je Stufe {storeCap} Strom-Stunden und lädt oder liefert bis zu {storeRate} Strom je Stunde. Überschuss am Tag oder bei Wind wird geladen, bei Flaute oder nachts entladen." },
  elektrolyse: { kurz: "Überschuss wird Treibstoff", lang: "Wandelt Überschuss aus Wind und Sonne in Treibstoff: {elecRatio} Strom-Stunden ergeben 1 Treibstoff, je Stufe nimmt sie bis zu {elecRate} Strom je Stunde auf. Erst wird der Bedarf gedeckt, dann der Speicher geladen – nur der Rest geht in die Elektrolyse. Kraftwerksstrom nimmt sie nie (sonst würde Treibstoff zu mehr Treibstoff). Braucht selbst keinen Strom. Das Blatt rechnet nach der Stromvorhersage vor, ob sich die nächste Stufe lohnt." },
  seekabel: { kurz: "Strom zu anderen Häfen", lang: "Verbindet diesen Hafen mit einem eigenen Hafen oder dem eines Allianzmitglieds (höchstens {cableKm} km, ein Kabel je Hafen). Der abgebende Hafen schickt seinen Ökostrom-Überschuss (nach der Elektrolyse) mit bis zu {cableRate} Strom je Stunde und Stufe; unterwegs gehen {cableLoss} % je 100 km verloren. Der Empfänger zieht ihn bei Mangel vor dem Speicher. Kriegsgegner können das Kabel durch Sabotage unterbrechen. Verwalten unter Versorgung → Seekabel." },
  lagerkomplex: { kurz: "Mehr Lagerplatz", lang: "Produktion füllt das Lager nur bis zur Lagergrenze. Beute, Lieferungen und Transporte dürfen darüber hinausgehen." },
  tiefbunker: { kurz: "Schützt vor Plünderung", lang: "Diese Menge je Ressource kann bei einem verlorenen Kampf nicht geplündert werden." },
  werft: { kurz: "Baut Schiffe", lang: "Korvetten, Zerstörer und Landungsschiffe, ab Stufe {ubootLevel} auch U-Boote. Jede Stufe beschleunigt den Bau um {werftSpeed}. {trainPower}" },
  kaserne: { kurz: "Bildet Bodentruppen aus", lang: "Schützen, Pioniere und Kampfpanzer. Nur Bodentruppen können landen, siegen und Beute holen. {trainPower}" },
  flugfeld: { kurz: "Flugzeuge und Stellplätze", lang: "Jede Stufe gibt {slots} Stellplätze. Flugzeuge kämpfen nur innerhalb ihrer Reichweite. Bei Sturm am Hafen starten reine Luftmissionen nicht. {trainPower}" },
  radarstation: { kurz: "Vorwarnung bei Angriffen", lang: "Meldet anrückende Angriffe vor der Ankunft: {radarFirst} Minuten auf Stufe 1, je weitere Stufe {radarStep} mehr. Ohne Radar siehst du einen Angriff erst bei Ankunft. Das Radar wird bei Strommangel zuerst versorgt; fehlt Strom, schrumpft die Vorwarnzeit anteilig, ganz ohne Strom gibt es keine. Nebel am Hafen kürzt sie um bis zu {fogRadar} %." },
  // Lagebild Stufe 3 (v1.23)
  startrampe: {
    kurz: "Startet Satelliten",
    lang: "Von hier starten Satelliten (Karte → Sichtungen). Braucht Kommandozentrale Stufe {padKz}, Forschungsamt Stufe {padFa} und Radarstation Stufe {padRadar}; die Technik kommt aus dem Zweig Raumfahrt. Ein optischer Satellit fliegt {satDaysOpt} Tage, ein Radarsatellit {satDays} Tage; jeder überfliegt alle {satPeriod} h einen {satStrip} km breiten Nord-Süd-Streifen, der jedes Mal {satShift} km nach Westen wandert; {satLive} min lang zeigt der Streifen alles, was gerade dort ist; danach bleibt das Gesehene bekannt. Der optische Satellit erkennt, sieht aber nicht durch Wolken; der Radarsatellit sieht durch Wolken, liefert aber nur Sichtungen. Jede Stufe über 1 senkt die Startkosten um {padDiscount} % (höchstens {padDiscountMax} %).",
  },
  stoersender: {
    kurz: "Stört fremdes Radar",
    lang: "Fremde Radarstationen, Radarposten und Radarsatelliten sehen im Umkreis von {jamKm} km um diesen Hafen {jamStep} % weniger weit je Stufe, höchstens {jamMax} % (ab Stufe 2 voll). Braucht {jamPower} Strom je Stufe; bei Strommangel ist er aus. Nachteil: Fremdes Radar in {jamReveal} km Umkreis erkennt den Störsender selbst. Voraussetzung: Radarstation Stufe {jamRadar}.",
  },
  forschungsamt: {
    kurz: "Forschung dieser Saison",
    lang: "Hier wird geforscht: eine Technik gleichzeitig, Boni bis zum Saisonende. Höhere Stufen öffnen weitere Techniken (die nötige Stufe steht bei jeder Technik), forschen 10 % schneller je Stufe und erhöhen die Chance auf einen Durchbruch. Forschung braucht Strom und wird bei Mangel zuletzt versorgt (Rang 4); dann dauert sie anteilig länger.",
  },
  nachrichtendienst: {
    kurz: "Spione und Gegenspionage",
    lang: "Bildet Spione aus (je Stufe {spyCap} mehr) und schickt sie auf Spionageeinsätze: Erkunden, Desinformation (ab Stufe 2), Kartell-Aufklärung (ab Stufe 2), Sabotage (ab Stufe 3). Jede Stufe gibt +1 auf den Erfolgswert deiner Spione und +1 Abwehr gegen fremde.",
  },
  hafenkommandantur: { kurz: "Missionsplätze und Börse", lang: "Jede zweite Stufe gibt einen weiteren Missionsplatz. Ab Stufe {market} öffnet die Börse; die Kasse – bis zu wie vielen Talern du an der Börse verkaufen kannst – wächst mit jeder Stufe." },
};

export const UNIT_TEXT: Record<string, string> = {
  korvette: "Schnelles, günstiges Kriegsschiff. Stark gegen Schnellboote der Piraten, jagt mit Wasserbomben U-Boote.",
  zerstoerer: "Schweres Kriegsschiff mit starker Flugabwehr und U-Jagd. Bonus gegen Korvetten.",
  landungsschiff: "Trägt Truppen für {lsTroops} Plätze und bis zu {lsCargo} Einheiten Beute. Ohne Landungsschiff keine Landung, kein Sieg.",
  uboot: "Getaucht und schwer zu fassen: feuert in einer eigenen Phase („U-Boot-Angriff“) vor dem Seegefecht Torpedos aus dem Verborgenen, stark gegen Landungsschiffe. Nur Einheiten mit U-Jagd (Korvette, Zerstörer) können es treffen. Gegen Küstenbatterien wirkungslos, gegen Schnellboote schwach.",
  schuetzen: "Günstige Infanterie. Landet beim Überfall und hält den eigenen Hafen gegen Kartell-Überfälle.",
  pioniere: "Halbieren den Schaden von Minensperren und knacken Bunkerlinien (Bonus ×4).",
  kampfpanzer: "Teuer, aber stark im Bodenkampf. Bonus gegen Schützen und Piratenmiliz. Braucht {panzerSize} Plätze auf dem Landungsschiff.",
  abfangjaeger: "Kämpft um die Luftüberlegenheit. Wer sie hat, trifft mit seinen Bombern härter.",
  jagdbomber: "Greift im Luftschlag Schiffe und Anlagen an, bevor das Seegefecht beginnt. Am Bodenkampf nimmt er nicht teil.",
  aufklaerungsdrohne: "Kämpft nicht. Schnell und mit großer Reichweite – ideal für Aufklärung.",
  minenleger: "Legt auf offener See nahe dem eigenen Hafen ein Minenfeld (Stärke {mineLayer} je Schiff). Fremde Verbände, die hindurchfahren, verlieren Schiffe.",
  minenraeumer: "Räumt fremde Minenfelder (Stärke {mineSweeper} je Schiff) und schützt im Verband vor Minen. Hat U-Jagd.",
  kolonieschiff: "Gründet einen weiteren Hafen auf einer freien Küste bis {colonyRange} km vom Heimathafen (Mission „Gründung“) und wird dabei verbraucht. Bringt {colonyStart} als Startvorrat mit. Kämpft nicht – mit Geleitschutz losschicken. Weitere Häfen ab Kommandozentrale Stufe {colonyLevels}. {colonyCosts}",
  spion: "Kämpft nicht und fährt in keinem Verband mit. Reist unauffällig und schnell zu Spionageeinsätzen; wird er enttarnt, ist er verloren und das Ziel erfährt den Absender.",
  kuestenbatterie: "Feuert im Seegefecht schwer auf Schiffe und im Bodenkampf auf gelandete Truppen.",
  flakstellung: "Schießt im Luftschlag auf angreifende Bomber.",
  bunkerlinie: "Muss im Bodenkampf fallen, bevor ein Angreifer siegen kann.",
  minensperre: "Trifft einmal jede Landung mit {mine} Schaden. Wird dabei nicht verbraucht.",
  schnellboot: "Boot des Freibeuter-Kartells.",
  piratenmiliz: "Fußvolk des Freibeuter-Kartells.",
  flaggschiff: "Sektion des Flaggschiffs „Leviathan“ im Saisonfinale. Jede Sektion sinkt für sich; das Flaggschiff ist versenkt, wenn keine mehr schwimmt.",
};

/** Zahlen für die Texte oben aus der Balance (ohne Balance die Startwerte). */
function numbers(b: Balance | undefined): Record<string, string> {
  const radar = b?.buildings.radarstation;
  return {
    cap: String(b?.building.levelCapAboveCommand ?? 3),
    ubootLevel: String(b?.units.uboot?.requiresLevel ?? 3),
    colonyRange: fmtNum(b?.expansion?.maxRangeKm ?? 900),
    colonyStart: Object.entries(b?.expansion?.startResources ?? { stahl: 1000, treibstoff: 500, elektronik: 250, proviant: 500 }).map(([r, n]) => `${fmtNum(n)} ${label(r)}`).join(", "),
    colonyLevels: (b?.expansion?.unlockCommandLevels ?? [5, 8]).join(" und "),
    // v1.35 (Nutzerentscheid 12): Gründungsgebühr ab dem 3. Hafen und täglicher Unterhalt je Außenposten.
    colonyCosts: [
      (b?.expansion as { colonyCostGrowth?: number } | undefined)?.colonyCostGrowth ? "Der 3. Hafen kostet beim Auslaufen zusätzlich eine Gründungsgebühr in Höhe eines Kolonieschiffs." : "",
      Object.keys((b?.expansion as { colonyUpkeepPerDay?: Record<string, number> } | undefined)?.colonyUpkeepPerDay ?? {}).length
        ? `Jeder Außenposten kostet täglich ${Object.entries((b?.expansion as { colonyUpkeepPerDay?: Record<string, number> }).colonyUpkeepPerDay ?? {}).map(([r, n]) => `${fmtNum(n)} ${label(r)}`).join(" und ")} Unterhalt (höchstens ihre eigene Gebäudeproduktion).`
        : "",
    ].filter(Boolean).join(" "),
    mineLayer: String((b?.units.minenleger as { mineLayer?: number } | undefined)?.mineLayer ?? 25), // See: Minen
    mineSweeper: String((b?.units.minenraeumer as { mineSweeper?: number } | undefined)?.mineSweeper ?? 30),
    werftSpeed: `${Math.round((b?.buildings.werft?.buildSpeedPerLevel ?? 0.1) * 100)} %`,
    slots: String(b?.buildings.flugfeld?.slotsPerLevel ?? 6),
    radarFirst: String((radar?.warningMinutesBase ?? 10) + (radar?.warningMinutesPerLevel ?? 5)),
    radarStep: String(radar?.warningMinutesPerLevel ?? 5),
    market: String(b?.buildings.hafenkommandantur?.marketFromLevel ?? 3),
    lsTroops: fmtNum(b?.units.landungsschiff?.troopSpace ?? 100),
    lsCargo: fmtNum(b?.units.landungsschiff?.cargo ?? 4000),
    panzerSize: String(b?.units.kampfpanzer?.size ?? 10),
    mine: fmtNum(b?.defenses.minensperre?.oneShotDamageToLanding ?? 300),
    spyCap: String(b?.units.spion?.maxPerLevel ?? 2),
    kwFuel: fmtNum(b?.buildings.kraftwerk?.fuelPerHourPerLevel ?? 0),
    windMax: fmtNum(b?.buildings.windpark?.windPowerPerLevel ?? 0),
    windCut: String(Math.round((b?.buildings.windpark?.stormCutoff ?? 1) * 100)),
    solarMax: fmtNum(b?.buildings.solarfeld?.solarPowerPerLevel ?? 0),
    cloudLoss: String(Math.round((b?.buildings.solarfeld?.cloudLoss ?? 0) * 100)),
    storeCap: fmtNum(b?.buildings.speicherwerk?.storagePerLevel ?? 0),
    storeRate: fmtNum(b?.buildings.speicherwerk?.storageRatePerLevel ?? 0),
    elecRatio: fmtNum(b?.buildings.elektrolyse?.electrolysisRatio ?? 10),
    elecRate: fmtNum(b?.buildings.elektrolyse?.electrolysisPerLevel ?? 0),
    cableKm: fmtNum(b?.power?.cable?.maxKm ?? 600),
    cableRate: fmtNum(b?.buildings.seekabel?.cablePerLevel ?? 0),
    cableLoss: String(Math.round((b?.power?.cable?.lossPer100Km ?? 0.1) * 100)),
    trainPower: "Während der Ausbildung braucht es Strom (Rang 3 nach Radar und Produktion); fehlt er, dauert die Ausbildung anteilig länger – die Fertigstellung wird beim Start mit der Stromprognose festgelegt.",
    fogRadar: String(Math.round((b?.weather?.fogRadarMax ?? 0) * 100)),
    // Lagebild Stufe 3
    padKz: String(b?.buildings.startrampe?.requires?.kommandozentrale ?? 8),
    padFa: String(b?.buildings.startrampe?.requires?.forschungsamt ?? 5),
    padRadar: String(b?.buildings.startrampe?.requires?.radarstation ?? 6),
    padDiscount: String(Math.round((b?.intel?.satellite?.discountPerLevel ?? 0) * 100)),
    padDiscountMax: String(Math.round((b?.intel?.satellite?.discountMax ?? 0) * 100)),
    satDays: String(Math.round(((b?.intel?.satellite?.types as Record<string, { lifetimeHours?: number }> | undefined)?.radar?.lifetimeHours ?? b?.intel?.satellite?.lifetimeHours ?? 168) / 24)),
    satDaysOpt: String(Math.round(((b?.intel?.satellite?.types as Record<string, { lifetimeHours?: number }> | undefined)?.optisch?.lifetimeHours ?? b?.intel?.satellite?.lifetimeHours ?? 168) / 24)), // v1.35
    satPeriod: String(b?.intel?.satellite?.periodHours ?? 6),
    satStrip: fmtNum(b?.intel?.satellite?.stripKm ?? 600),
    satShift: fmtNum(b?.intel?.satellite?.shiftKm ?? 1400),
    satLive: String(b?.intel?.satellite?.liveMinutes ?? 20),
    jamKm: String(b?.intel?.counter?.jammerRadiusKm ?? 200),
    jamStep: String(Math.round((b?.intel?.counter?.jammerPerLevel ?? 0.25) * 100)),
    jamMax: String(Math.round((b?.intel?.counter?.jammerMax ?? 0.5) * 100)),
    jamReveal: String(b?.intel?.counter?.jammerRevealKm ?? 600),
    jamPower: String(b?.buildings.stoersender?.powerPerLevel ?? 10),
    jamRadar: String(b?.buildings.stoersender?.requires?.radarstation ?? 5),
  };
}

function fillNumbers(text: string, b: Balance | undefined): string {
  const n = numbers(b);
  return text.replace(/\{(\w+)\}/g, (m, k: string) => n[k] ?? m);
}

/** Beschreibung einer Einheit mit Zahlen aus der Balance. */
export function unitText(b: Balance | undefined, id: string): string {
  return fillNumbers(UNIT_TEXT[id] ?? "", b);
}

/** Lange Beschreibung eines Gebäudes mit Zahlen aus der Balance. */
export function buildingText(b: Balance | undefined, id: string): string {
  return fillNumbers(BUILDING_TEXT[id]?.lang ?? "", b);
}

export type Tone = "see" | "land" | "luft" | "anlage" | "feind" | "gebaeude";

export function unitTone(balance: Balance, id: string): Tone {
  if (balance.defenses[id]) return "anlage";
  if (balance.npcUnits[id]) return "feind";
  const b = balance.units[id]?.branch;
  return b === "see" ? "see" : b === "luft" ? "luft" : "land";
}

/** Wirkung eines Gebäudes auf Stufe L als kurzer Text (null, wenn es nichts Messbares gibt). */
export function buildingEffect(balance: Balance, id: string, level: number, from?: number): string | null {
  const def = balance.buildings[id];
  if (!def) return null;
  const g = balance.building.productionGrowth;
  if (def.produces) {
    // Gebäude und Hafen gesamt getrennt nennen: Die Grundproduktion des Hafens läuft auch ohne Werk (sonst wirkt
    // „+0/h“ wie Stillstand); mit `from` (Vergleichsstufe) zusätzlich, was der Ausbau bringt.
    const trickle = balance.baseTricklePerHour?.[def.produces] ?? 0;
    const at = (l: number) => (l < 1 ? 0 : Math.round((def.perHour ?? 0) * g ** (l - 1)));
    const own = at(level);
    const gain = from !== undefined && level > from ? ` (+${fmtNum(own - at(from))})` : "";
    const lines = [`${nameOf(id)} +${fmtNum(own)} ${label(def.produces)}/h${gain}`];
    if (trickle > 0) lines.push(`Hafen gesamt +${fmtNum(own + trickle)}/h`);
    if (level >= 1) lines.push(`braucht ${fmtNum((def.powerPerLevel ?? 0) * level)} Strom`);
    return lines.join("\n"); // eine Angabe je Zeile (Base.tsx: whitespace-pre-line)
  }
  if (def.powerSupplyPerLevel) return `${fmtNum(def.powerSupplyPerLevel * level)} Strom, verbraucht ${fmtNum((def.fuelPerHourPerLevel ?? 0) * level)} Treibstoff/h`;
  if (def.windPowerPerLevel) return `bis ${fmtNum(def.windPowerPerLevel * level)} Strom bei vollem Wind`;
  if (def.solarPowerPerLevel) return `bis ${fmtNum(def.solarPowerPerLevel * level)} Strom bei voller Sonne`;
  if (def.storagePerLevel) return `${fmtNum(def.storagePerLevel * level)} Speicher, ${fmtNum((def.storageRatePerLevel ?? 0) * level)} Strom/h`;
  if (def.capacityBase) return `${fmtNum(def.capacityBase * (def.capacityGrowth ?? 1) ** level)} je Ressource`;
  if (def.protectedBase) return `${fmtNum(def.protectedBase * (def.protectedGrowth ?? 1) ** level)} je Ressource geschützt`;
  if (def.commandPointsBase !== undefined) return `${fmtNum(commandPointsAt(level, balance))} Kommandopunkte`; // v1.24: ab KZ commandPointsLateFromLevel (v1.38: 8) mehr je Stufe
  if (balance.espionage?.building === id) {
    if (level < 1) return "noch keine Spione";
    return `bis ${(balance.units[balance.espionage.unit]?.maxPerLevel ?? 0) * level} Spione, Erfolg und Abwehr +${level * balance.espionage.attackPerLevel}`;
  }
  const power = def.powerPerLevel && level >= 1 ? `, braucht ${fmtNum(def.powerPerLevel * level)} Strom` : "";
  if (def.slotsPerLevel) return `${def.slotsPerLevel * level} Stellplätze, Bau ${level < 1 ? "–" : `+${Math.round((def.buildSpeedPerLevel ?? 0) * (level - 1) * 100)} %`}${power}`;
  if (def.buildSpeedPerLevel) return level < 1 ? "noch nicht gebaut" : `Bautempo +${Math.round(def.buildSpeedPerLevel * (level - 1) * 100)} %${power}`;
  if (def.researchSpeedPerLevel !== undefined) {
    if (level < 1) return "noch keine Forschung";
    const bt = balance.research?.breakthrough;
    const chance = bt ? Math.min(bt.maxChance, bt.baseChance + bt.perBuildingLevel * level) : 0;
    return `Forschung +${Math.round(def.researchSpeedPerLevel * (level - 1) * 100)} % schneller, Durchbruch ${Math.round(chance * 100)} %${power}`;
  }
  if (def.warningMinutesBase !== undefined) return level < 1 ? "keine Vorwarnung" : `${def.warningMinutesBase + (def.warningMinutesPerLevel ?? 0) * level} min Vorwarnung${power}`;
  // Lagebild Stufe 3
  const cb = balance.intel?.counter;
  if (cb && id === cb.jammer) return level < 1 ? "kein Störsender" : `fremdes Radar −${Math.round(Math.min(cb.jammerMax, cb.jammerPerLevel * level) * 100)} % in ${cb.jammerRadiusKm} km${power}`;
  const sb = balance.intel?.satellite;
  if (sb && id === sb.launchpad) return level < 1 ? "keine Starts" : `Satellitenstart möglich${level > 1 ? `, Startkosten −${Math.round(Math.min(sb.discountMax ?? 0, (sb.discountPerLevel ?? 0) * (level - 1)) * 100)} %` : ""}`;
  if (def.missionSlotsBase !== undefined) {
    const slots = def.missionSlotsBase + Math.floor(level / 2) * (def.missionSlotsPerTwoLevels ?? 0);
    const market = level >= (def.marketFromLevel ?? 99) ? `, Kasse ${fmtNum((def.creditLimitPerLevel ?? 0) * level)} Taler` : "";
    return `${slots} ${slots === 1 ? "Missionsplatz" : "Missionsplätze"}${market}`;
  }
  return null;
}

function label(r: string): string {
  return { stahl: "Stahl", treibstoff: "Treibstoff", elektronik: "Elektronik", proviant: "Proviant", werft: "Werft", kaserne: "Kaserne", flugfeld: "Flugfeld", nachrichtendienst: "Nachrichtendienst" }[r] ?? r;
}

/**
 * Verlust bei Abbruch eines Ausbaus oder einer Ausbildung: erstattet wird je Ressource
 * floor(Kosten × Restzeit / Gesamtdauer); ein noch nicht begonnener Auftrag voll.
 */
export function cancelLoss(cost: Record<string, number>, startedAt: number, finishesAt: number, now: number): Record<string, number> {
  if (startedAt > now) return {};
  const rest = Math.max(0, finishesAt - now) / Math.max(1, finishesAt - startedAt);
  const loss: Record<string, number> = {};
  for (const [r, v] of Object.entries(cost)) {
    const lost = v - Math.floor(v * rest);
    if (lost > 0) loss[r] = lost;
  }
  return loss;
}

/** Rückfrage-Text für einen Abbruch mit Teilverlust. */
export function cancelQuestion(what: string, loss: Record<string, number>): string {
  const parts = Object.entries(loss).map(([r, v]) => `${fmtNum(v)} ${label(r)}`);
  return parts.length === 0
    ? `${what} abbrechen? Die Kosten werden voll erstattet.`
    : `${what} abbrechen? Erstattet wird nur der Anteil der Restzeit – verloren gehen etwa ${parts.join(", ")}.`;
}

/** Kennzahlen einer Einheit oder Anlage für Info-Blätter. */
export function unitStats(balance: Balance, id: string): [string, string][] {
  const u = balance.units[id] ?? balance.npcUnits[id];
  const d = balance.defenses[id];
  const a = u?.attack ?? d?.attack;
  if (u?.covert) {
    const e = balance.espionage;
    const rows: [string, string][] = [["Kampf", "kämpft nicht"], ["Reise", `${e?.speedKmh ?? 0} km/h, ohne Treibstoff`], ["Höchstzahl", `${u.maxPerLevel ?? 0} je Stufe ${label(u.builtIn ?? "")}`]];
    if (u.upkeepPerHour) rows.push(["Unterhalt", `${u.upkeepPerHour} Proviant/h`]);
    return rows;
  }
  const rows: [string, string][] = [["Lebenspunkte", fmtNum(u?.hp ?? d?.hp ?? 0)]];
  if (a && u?.branch === "luft") {
    // Nur die Werte, die der Kampf benutzt: Bomber treffen im Luftschlag Schiffe (See) und Anlagen, Jäger kämpfen um die Luft.
    const bomber = a.see > 0 || ("anlage" in a && (a.anlage ?? 0) > 0);
    if (bomber) rows.push(["Angriff Schiffe", String(a.see)], ["Angriff Anlagen", String(a.anlage ?? 0)]);
    else if (a.luft > 0) rows.push(["Angriff Luft", String(a.luft)]);
    else rows.push(["Angriff", "kämpft nicht"]);
  } else if (a) {
    rows.push(["Angriff See", String(a.see)], ["Angriff Luft", String(a.luft)], ["Angriff Land", String(a.land)]);
    if ("anlage" in a && a.anlage) rows.push(["Angriff Anlagen", String(a.anlage)]);
    if ("uboot" in a && a.uboot) rows.push(["U-Jagd", String(a.uboot)]);
  }
  if (u?.submerged) rows.push(["Getaucht", "nur durch U-Jagd zu treffen"]);
  if (u?.requiresLevel && u.requiresLevel > 1) rows.push(["Bau ab", `${label(u.builtIn ?? "")} Stufe ${u.requiresLevel}`]);
  if (d?.oneShotDamageToLanding) rows.push(["Schaden je Landung", String(d.oneShotDamageToLanding)]);
  if (u?.bonus) for (const [t, f] of Object.entries(u.bonus)) rows.push([`Bonus gegen ${t}`, `×${f}`]);
  if (u?.speedKmh) rows.push(["Tempo", `${u.speedKmh} km/h`]);
  if (u?.rangeKm) rows.push(["Reichweite", `${fmtNum(u.rangeKm)} km`]);
  if (u?.fuelPer100Km) rows.push(["Treibstoff", `${u.fuelPer100Km} je 100 km`]);
  if (u?.cargo) rows.push(["Ladung", fmtNum(u.cargo)]);
  if (u?.troopSpace) rows.push(["Truppenraum", fmtNum(u.troopSpace)]);
  if (u?.size) rows.push(["Platzbedarf", String(u.size)]);
  if (u?.commandPoints !== undefined) rows.push(["Kommandopunkte", u.commandPoints.toLocaleString("de-DE")]);
  if (u?.upkeepPerHour) rows.push(["Unterhalt", `${u.upkeepPerHour} Proviant/h`]);
  return rows;
}
