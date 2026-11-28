// Lage → „Spieler ohne Allianz – einladen“ (ENTSCHEIDUNGEN-8.md, „Lage: Einladen“): nur für Führung und Offiziere
// (wer einladen darf) einer Allianz mit freien Plätzen. Vorgeschlagen werden Menschen mit Hafen ohne Allianz, die in
// den letzten INVITE_ACTIVE_DAYS Tagen gespielt haben und nicht ganz neu sind (mindestens INVITE_MIN_AGE_HOURS
// angemeldet), ohne offene Einladung oder Anfrage bei dieser Allianz. Höchstens INVITE_MAX Namen, zuletzt Gesehene zuerst.
import { and, desc, eq, gte, isNull, lte, notExists, sql } from "drizzle-orm";
import { tables, type DbOrTx } from "@tidefront/db";
import { allianceMaxSize, membershipOf } from "./alliance-core.ts";

const HOUR_MS = 3_600_000;
export const INVITE_MIN_AGE_HOURS = 24;
export const INVITE_ACTIVE_DAYS = 7;
export const INVITE_MAX = 6;

export interface InviteCandidates {
  /** Der Spieler darf einladen und es gibt freie Plätze. */
  show: boolean;
  free: number;
  tag: string | null;
  players: { id: number; name: string; lastSeenMs: number | null; days: number }[];
}

export async function inviteCandidates(db: DbOrTx, playerId: number, nowMs = Date.now()): Promise<InviteCandidates> {
  const none: InviteCandidates = { show: false, free: 0, tag: null, players: [] };
  const m = await membershipOf(db, playerId);
  if (!m || (m.role !== "fuehrung" && m.role !== "offizier")) return none;
  const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(tables.allianceMember).where(eq(tables.allianceMember.allianceId, m.allianceId));
  const free = (await allianceMaxSize(db)) - (n?.n ?? 0);
  if (free <= 0) return { ...none, tag: m.tag };
  const p = tables.player;
  const am = tables.allianceMember;
  const r = tables.allianceRequest;
  const rows = await db.select({ id: p.id, name: p.name, lastSeenAt: p.lastSeenAt, createdAt: p.createdAt }).from(p)
    .where(and(
      isNull(p.botProfile),
      sql`${p.id} <> ${playerId}`,
      lte(p.createdAt, new Date(nowMs - INVITE_MIN_AGE_HOURS * HOUR_MS)),
      gte(p.lastSeenAt, new Date(nowMs - INVITE_ACTIVE_DAYS * 24 * HOUR_MS)),
      sql`exists (select 1 from base b where b.player_id = ${p.id})`,
      notExists(db.select({ x: am.playerId }).from(am).where(eq(am.playerId, p.id))),
      notExists(db.select({ x: r.id }).from(r).where(and(eq(r.playerId, p.id), eq(r.allianceId, m.allianceId)))),
    ))
    .orderBy(desc(p.lastSeenAt), p.id).limit(INVITE_MAX);
  return {
    show: rows.length > 0, free, tag: m.tag,
    players: rows.map((x) => ({ id: x.id, name: x.name, lastSeenMs: x.lastSeenAt?.getTime() ?? null, days: Math.floor((nowMs - x.createdAt.getTime()) / (24 * HOUR_MS)) })),
  };
}
