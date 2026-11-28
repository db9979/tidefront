// Bauabbruch: welche weiteren Aufträge der Server mit streicht (game-core resolution.ts cancelUpgrade) – spätere Stufen
// desselben Gebäudes und Aufträge über dem Deckel „Kommandozentrale + levelCapAboveCommand“, wenn eine Stufe der
// Kommandozentrale wegfällt (Prüfbericht W-6). Gleiche Prüfung wie der Server, für die Rückfrage vor dem Abbruch.

export interface QueueItem { buildingId: string; targetLevel: number }

/** Aufträge, die beim Abbruch von `queue[index]` zusätzlich wegfallen (voll erstattet). */
export function cancelAlsoRemoves(
  queue: readonly QueueItem[],
  index: number,
  levels: Record<string, number>,
  rules: { maxLevel: number; levelCapAboveCommand: number },
): QueueItem[] {
  const lv: Record<string, number> = { ...levels };
  const out: QueueItem[] = [];
  queue.forEach((o, i) => {
    if (i === index) return;
    const level = lv[o.buildingId] ?? 0;
    const cap = o.buildingId === "kommandozentrale" ? rules.maxLevel : Math.min(rules.maxLevel, (lv.kommandozentrale ?? 0) + rules.levelCapAboveCommand);
    if (o.targetLevel !== level + 1 || o.targetLevel > cap) { out.push({ buildingId: o.buildingId, targetLevel: o.targetLevel }); return; }
    lv[o.buildingId] = o.targetLevel;
  });
  return out;
}
