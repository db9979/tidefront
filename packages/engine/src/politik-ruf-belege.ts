// Weltpolitik Stufe 2, Ruf – weitere Belege nach Vorlage 3.3 (ENTSCHEIDUNGEN-8.md, „Ruf: Lücken zur Vorlage“):
//  - Handel: gezahlte Gebühren in Talern je Geschäft (Börse, KI-Verträge, Spielerhandel, Spielerverträge). Geschäfte
//    zwischen zwei Menschen zählen nur ohne Absprache-Verbindung (colluded vor dem Geschäft bzw. Vertrag `counts`).
//  - Weltereignis bekämpft (Sieg oder ≥ worldEventMinShare der Lebenspunkte, auch das Finale): + worldEvent.
//  - Minentreffer an einem Kapitän ohne Krieg: minesPerDay für den Minenleger (höchstens einmal je Tag).
//  - Sammelangriff auf ein Schwachziel ohne Krieg: wie ein Überfall (Teilnehmer, für die das Ziel schwach ist).
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import type { RufBalance, RufEntry } from "@tidefront/game-core";
import { tables, type DbOrTx } from "@tidefront/db";
import { atWar } from "./alliance-core.ts";
import { colluded } from "./pvp.ts";

export type AddRuf = (id: number | null, e: RufEntry) => void;
export type IsHuman = (id: number) => Promise<boolean>;

/** Verträge, die die Gebühren eines Geschäfts mc-<id>:… erklären (Art, Parteien, Strafen in Cent, zählt). */
export interface RufContract { id: number; kind: string; sellerId: number | null; buyerId: number | null; sp: number; bp: number; counts: boolean }

const PLAYER_ACC = (ids: number[]) => sql.join(ids.map((id) => sql`${`player:${id}`}`), sql`, `);

/**
 * Handel: gezahlte Gebühr (Konto `fees`, Taler) je Geschäft. Ein Mensch: zählt für ihn (Börse, KI-Vertrag). Zwei
 * Menschen: Spielerhandel (po-…) für den, der die Taler empfängt und damit die Gebühr zahlt; Spielervertrag (mc-…)
 * je zur Hälfte – beides nur ohne Absprache-Verbindung. Vertragsstrafen, die bei Spielerverträgen ebenfalls in `fees`
 * fließen, sind keine Gebühr (abgezogen; Kündigung zählt gar nicht). Andere Geschäfte mit zwei Menschen zählen nicht.
 */
export async function feeEntries(
  db: DbOrTx, sinceMs: number, ids: number[], only: boolean, contracts: Map<number, RufContract>, add: AddRuf, isHuman: IsHuman,
): Promise<void> {
  const scope = only
    ? sql`trade_id in (select trade_id from trade_ledger where account in (${PLAYER_ACC(ids)}) and asset = 'credits' and t_ms >= ${sinceMs})`
    : sql`t_ms >= ${sinceMs}`;
  const rows = await db.execute<{ tid: string; pids: number[] | null; t: string; fee: number }>(sql`
    with f as (select trade_id, min(t_ms) t, sum(amount)::float8 fee from trade_ledger
               where account = 'fees' and asset = 'credits' and ${scope} group by trade_id),
         p as (select l.trade_id, array_agg(distinct pl.id) pids from trade_ledger l
               join player pl on l.account = 'player:' || pl.id
               where pl.bot_profile is null and l.account like 'player:%' and l.trade_id in (select trade_id from f) group by l.trade_id)
    select f.trade_id tid, p.pids, f.t, f.fee from f left join p using (trade_id) where f.fee > 0`);
  const offerIds: number[] = [];
  for (const r of rows) {
    const m = /^po-(\d+):accept$/.exec(r.tid);
    if (m) offerIds.push(Number(m[1]));
  }
  const o = tables.playerOffer;
  const offers = new Map((offerIds.length === 0 ? [] : await db.select({ id: o.id, sellerId: o.sellerId, buyerId: o.buyerId, give: o.give, want: o.want })
    .from(o).where(inArray(o.id, offerIds))).map((x) => [x.id, x]));
  for (const r of rows) {
    const at = Number(r.t);
    let fee = Number(r.fee);
    const pids = (r.pids ?? []).map(Number);
    const po = /^po-(\d+):accept$/.exec(r.tid);
    const mc = /^mc-(\d+):(settle|cancel)$/.exec(r.tid);
    if (po) {
      const offer = offers.get(Number(po[1]));
      if (!offer || offer.buyerId === null) continue;
      const payer = offer.give === "credits" ? offer.buyerId : offer.want === "credits" ? offer.sellerId : null;
      if (payer === null || !(await isHuman(payer))) continue;
      const other = payer === offer.buyerId ? offer.sellerId : offer.buyerId;
      // Verbindung vor diesem Geschäft (das Geschäft selbst begründet eine).
      if ((await isHuman(other)) && (await colluded(db, payer, other, at - 1))) continue;
      add(payer, { atMs: at, kind: "handel", amount: fee, ref: `handel:${r.tid}` });
      continue;
    }
    if (mc) {
      const c = contracts.get(Number(mc[1]));
      if (c && c.kind !== "ki") {
        if (mc[2] === "cancel" || !c.counts) continue; // Strafe der Kündigung bzw. verbundene Spieler
        fee -= (c.sp + c.bp) / 100;
        if (fee <= 0) continue;
        const humans = [c.sellerId, c.buyerId].filter((x): x is number => x !== null && pids.includes(x));
        for (const h of humans) add(h, { atMs: at, kind: "handel", amount: fee / humans.length, ref: `handel:${r.tid}` });
        continue;
      }
    }
    if (pids.length === 1) add(pids[0], { atMs: at, kind: "handel", amount: fee, ref: `handel:${r.tid}` });
  }
}

/** Weltereignisse der Saison (auch das Finale): Sieg oder genug Schaden, gebucht zum Ende des Ereignisses. */
export async function worldEventEntries(db: DbOrTx, seasonId: number, sinceMs: number, ids: number[], cfg: RufBalance, add: AddRuf): Promise<void> {
  if (!(cfg.worldEvent && cfg.worldEvent > 0)) return;
  const w = tables.worldEvent;
  const d = tables.worldEventDamage;
  const events = await db.select({ id: w.id, winner: w.winnerPlayerId, endedAt: w.endedAt, initialHp: sql<number | null>`(${w.data}->>'initialHp')::float8` })
    .from(w).where(and(eq(w.seasonId, seasonId), eq(w.status, "ended"), gte(w.endedAt, new Date(sinceMs))));
  if (events.length === 0) return;
  const dmg = await db.select({ eventId: d.eventId, playerId: d.playerId, hp: d.hp }).from(d).where(inArray(d.eventId, events.map((e) => e.id)));
  const people = new Set(ids);
  const minShare = cfg.worldEventMinShare ?? 0.05;
  for (const ev of events) {
    if (!ev.endedAt) continue;
    const rows = dmg.filter((x) => x.eventId === ev.id);
    const total = Number(ev.initialHp ?? 0) > 0 ? Number(ev.initialHp) : rows.reduce((s, x) => s + x.hp, 0);
    for (const r of rows) {
      if (!people.has(r.playerId)) continue;
      if (r.playerId === ev.winner || (total > 0 && r.hp >= minShare * total)) {
        add(r.playerId, { atMs: ev.endedAt.getTime(), kind: "weltereignis", ref: `weltereignis:${ev.id}` });
      }
    }
  }
}

/**
 * Minentreffer: Bericht „minen“ einer Durchfahrt (Verband: Angreifer ist der Getroffene) oder eines Handelskonvois
 * (Verteidiger), die Besitzer stehen je Treffer im Bericht (ownerId, seit diesem Stand). Abzug für jeden menschlichen
 * Besitzer, wenn der Getroffene ein Mensch ist und kein Krieg zwischen beiden herrscht.
 */
export async function mineEntries(db: DbOrTx, sinceMs: number, ids: number[], only: boolean, add: AddRuf, isHuman: IsHuman): Promise<void> {
  if (ids.length === 0) return;
  const br = tables.battleReport;
  const owned = only
    ? sql`and exists (select 1 from jsonb_array_elements(${br.report}->'mines'->'hits') h where (h->>'ownerId')::int in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}))`
    : sql``;
  const rows = await db.execute<{ id: number; action: string; attacker: number | null; defender: number | null; at: Date | string; owners: number[] | null }>(sql`
    select ${br.id} id, ${br.report}->'mines'->>'action' action, ${br.attackerPlayerId} attacker, ${br.defenderPlayerId} defender, ${br.createdAt} at,
      (select array_agg(distinct (h->>'ownerId')::int) from jsonb_array_elements(${br.report}->'mines'->'hits') h where h ? 'ownerId') owners
    from ${br} where ${br.kind} = 'minen' and ${br.createdAt} >= ${new Date(sinceMs).toISOString()}::timestamptz
      and ${br.report}->'mines'->>'action' in ('durchfahrt', 'konvoi') and jsonb_typeof(${br.report}->'mines'->'hits') = 'array' ${owned}`);
  for (const r of rows) {
    const victim = r.action === "durchfahrt" ? r.attacker : r.defender;
    if (victim === null || !(await isHuman(Number(victim)))) continue;
    const at = new Date(r.at).getTime();
    for (const owner of (r.owners ?? []).map(Number)) {
      if (owner === Number(victim) || (await atWar(db, owner, Number(victim), at))) continue;
      add(owner, { atMs: at, kind: "minen", ref: `bericht:${r.id}` });
    }
  }
}

/** Sammelangriff auf einen Menschen: jeder Teilnehmer, für den das Ziel ein Schwachziel war (Bericht weakBy, ohne Krieg). */
export async function jointRaidEntries(db: DbOrTx, sinceMs: number, ids: number[], only: boolean, add: AddRuf, isHuman: IsHuman): Promise<void> {
  if (ids.length === 0) return;
  const br = tables.battleReport;
  const mine = only ? sql`and exists (select 1 from jsonb_array_elements_text(${br.report}->'weakBy') x where x::int in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}))` : sql``;
  const rows = await db.execute<{ id: number; defender: number | null; at: Date | string; weak: number[] | null }>(sql`
    select ${br.id} id, ${br.defenderPlayerId} defender, ${br.createdAt} at,
      (select array_agg(x::int) from jsonb_array_elements_text(${br.report}->'weakBy') x) weak
    from ${br} where ${br.kind} = 'sammelangriff' and ${br.createdAt} >= ${new Date(sinceMs).toISOString()}::timestamptz
      and jsonb_typeof(${br.report}->'weakBy') = 'array' ${mine}`);
  for (const r of rows) {
    if (r.defender === null || !(await isHuman(Number(r.defender)))) continue;
    for (const pid of new Set((r.weak ?? []).map(Number))) add(pid, { atMs: new Date(r.at).getTime(), kind: "schwachziel", ref: `bericht:${r.id}` });
  }
}
