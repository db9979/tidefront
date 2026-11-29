// Steuerbare Uhr der Testumgebung (Server-Tests und E2E, nie Produktion; ENTSCHEIDUNGEN-9, „Zuverlässige Tests“).
// Tagesgrenzen im Spiel (Tagesmerker, „morgen“, Ruhezeit 23–7 Uhr, Nachtschild, Tageswerte) hängen nur an der Ortszeit
// der Spielzeitzone (gameTimeZone = TZ der Umgebung) bzw. der Zeitzone des Browsers. Statt die absolute Zeit zu
// verbiegen (Postgres rechnet mit now(), Ereignisse mit Zeitstempeln), wählt die Testumgebung eine feste
// Etc/GMT-Zeitzone, in der beim Start eine gewünschte Uhrzeit gilt – Vorgabe 12 Uhr: ein Lauf von bis zu
// zwei Stunden kreuzt dann weder Mitternacht noch die Ruhezeit. Ganze Stunden (Etc/GMT kennt nur ganze Stunden);
// die Minuten laufen mit der echten Uhr. Postgres, Node und Chromium kennen dieselben Etc/GMT-Namen.

/** Vorgabe der Testuhr: Mittag. */
export const TEST_CLOCK_DEFAULT = "12:00";

/** "HH" oder "HH:MM" → Stunde 0–23; null bei ungültiger Angabe. */
export function testClockHour(target: string): number | null {
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(target.trim());
  if (!m) return null;
  const h = Number(m[1]);
  return h >= 0 && h < 24 ? h : null;
}

/**
 * Etc/GMT-Zeitzone, in der zur Zeit `nowMs` die Stunde von `target` gilt (Versatz −12 … +11 h).
 * Achtung Vorzeichen: Etc/GMT-5 ist UTC+5 (POSIX-Schreibweise der IANA-Datenbank).
 */
export function testClockZone(target: string = TEST_CLOCK_DEFAULT, nowMs: number = Date.now()): string {
  const hour = testClockHour(target);
  if (hour === null) throw new Error(`Testuhr: ungültige Uhrzeit „${target}“ (erwartet HH:MM)`);
  const utcH = new Date(nowMs).getUTCHours();
  const off = ((((hour - utcH + 12) % 24) + 24) % 24) - 12;
  return off === 0 ? "Etc/UTC" : `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`;
}

/** Versatz der Testzeitzone zu UTC in Minuten (für tzOffsetMinutes in Tests). */
export function testZoneOffsetMinutes(zone: string): number {
  if (zone === "Etc/UTC" || zone === "UTC") return 0;
  const m = /^Etc\/GMT([+-])(\d{1,2})$/.exec(zone);
  if (!m) throw new Error(`Testuhr: keine Etc/GMT-Zeitzone: ${zone}`);
  return (m[1] === "-" ? 1 : -1) * Number(m[2]) * 60;
}
