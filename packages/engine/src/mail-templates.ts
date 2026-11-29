// E-Mail-Vorlagen (Stil „Hafenpapier“ wie die App): tabellenbasiert mit Inline-CSS, hell und dunkel, mit Textversion.
// Das Erscheinungsbild hängt nur an MAIL_THEME; ein neues Design ändert hier Farben und Schrift.
import { blockDarkCss, blockHtml, blockText, type MailBlock } from "./mail-blocks.ts";
export type { Cell, MailBlock, Tone } from "./mail-blocks.ts";

export const MAIL_THEME = {
  brand: "TIDEFRONT",
  tagline: "Nordatlantik · Mittelmeer",
  /** Stil „Hafenpapier“ (wie die App): Papier, Tinte, Haarlinien; Akzentblau für Zeichen, Rot nur für Verlust/Alarm.
   *  Schriften der App als Wunsch, dahinter web-sichere Rückfälle (Arial, Georgia, Menlo). */
  font: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  headingFont: "Newsreader, Georgia, 'Times New Roman', serif",
  mono: "'JetBrains Mono', Menlo, Consolas, 'Courier New', monospace",
  radius: "2px",
  /** Hell (Hafenpapier) */
  page: "#f5f1e8",
  panel: "#fffdf7",
  text: "#1a2230",
  muted: "#545d6b",
  line: "#ddd5c4",
  /** Kopf: Papier mit Tintenlinie (wie die Kopfleiste der App). */
  header: "#f5f1e8",
  headerText: "#1a2230",
  headerMuted: "#545d6b",
  /** Knopf: Tinte mit Papierschrift */
  accent: "#1a2230",
  accentText: "#f5f1e8",
  /** Akzentblau für Aufzählungszeichen (früher Siegelrot – Rot bleibt dem Alarm vorbehalten). */
  seal: "#1f4e79",
  factBg: "#f8f4ec",
  /** Dunkel (prefers-color-scheme: dark) – „Nachtpapier“ */
  darkPage: "#121417",
  darkPanel: "#1a1d21",
  darkText: "#ece6da",
  darkMuted: "#a9a397",
  darkLine: "#30343a",
  darkFactBg: "#16181b",
  darkAccent: "#ece6da",
  darkAccentText: "#121417",
  darkSeal: "#8db6e0",
  /** Ergebnisfarben (Banner, Kacheln, Zellen): Schrift kräftig, Grund hell getönt; dunkel umgekehrt. */
  win: "#2c6a4a",
  winBg: "#e4eee6",
  loss: "#b3361f",
  lossBg: "#f8e6e1",
  warn: "#93441a",
  warnBg: "#f6e9de",
  infoBg: "#ede7da",
  /** Abgesetzte Tabellenzeilen. */
  stripe: "#faf7f0",
  darkWin: "#8fc9a3",
  darkWinBg: "#15291d",
  darkLoss: "#ff8f78",
  darkLossBg: "#3a1a14",
  darkWarn: "#f0a070",
  darkWarnBg: "#2e2016",
  darkInfoBg: "#1f2226",
  darkStripe: "#1d2024",
};

export type MailTheme = typeof MAIL_THEME;

export interface MailContent {
  /** Betreff; ohne Spielnamen (wird vorangestellt). */
  subject: string;
  heading: string;
  /** Absätze. */
  paragraphs: string[];
  /** Kennzahlen als Paare (Bezeichnung, Wert). */
  facts?: [string, string][];
  /** Aufzählung (z. B. gebündelte Meldungen). */
  items?: string[];
  /** Ausführlicher Inhalt (Banner, Kacheln, Tabellen …), steht nach den Absätzen und vor facts/items. */
  blocks?: MailBlock[];
  /** Vorschauzeile im Posteingang; Vorgabe: erster Absatz bzw. Überschrift. */
  preheader?: string;
  button?: { label: string; url: string };
  /** Zusätzlicher Link unter dem Knopf (z. B. „Im Kampfsimulator öffnen“). */
  link?: { label: string; url: string };
  /** Abmeldelink in der Fußzeile; fehlt er, steht dort nur der Hinweis. */
  unsubscribeUrl?: string;
  /** Beschriftung des Links in der Fußzeile; Vorgabe „E-Mail-Benachrichtigungen abbestellen“. */
  unsubscribeLabel?: string;
  footerNote?: string;
}

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function renderMail(c: MailContent, theme: MailTheme = MAIL_THEME): RenderedMail {
  const t = theme;
  const subject = `${t.brand}: ${c.subject}`;
  const p = (s: string) =>
    `<p class="tf-text" style="margin:0 0 14px 0;font-size:16px;line-height:24px;color:${t.text};">${esc(s)}</p>`;
  const facts = (c.facts ?? []).length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="tf-facts" style="margin:6px 0 18px 0;border-collapse:collapse;">
${(c.facts ?? []).map(([k, v]) => `<tr><td class="tf-muted" style="padding:9px 0;font-size:13px;color:${t.muted};border-top:1px solid ${t.line};">${esc(k)}</td><td class="tf-text" align="right" style="padding:9px 0;font-family:${t.mono};font-size:15px;font-weight:600;color:${t.text};border-top:1px solid ${t.line};">${esc(v)}</td></tr>`).join("\n")}
</table>`
    : "";
  const items = (c.items ?? []).length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px 0;">
${(c.items ?? []).map((s) => `<tr><td width="18" valign="top" class="tf-seal" style="padding:4px 0;color:${t.seal};font-size:13px;line-height:22px;">&#9670;</td><td class="tf-text" style="padding:4px 0;font-size:15px;line-height:22px;color:${t.text};">${esc(s)}</td></tr>`).join("\n")}
</table>`
    : "";
  const blocks = (c.blocks ?? []).map((b) => blockHtml(b, t)).filter(Boolean).join("\n");
  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 6px 0;"><tr><td class="tf-btn" style="border-radius:${t.radius};background:${t.accent};">
<a href="${esc(c.button.url)}" class="tf-btn-a" style="display:inline-block;padding:15px 26px;font-size:16px;line-height:20px;font-weight:600;color:${t.accentText};text-decoration:none;border-radius:${t.radius};font-family:${t.font};">${esc(c.button.label)}</a>
</td></tr></table>`
    : "";
  const link = c.link
    ? `<p style="margin:10px 0 0 0;font-size:14px;line-height:20px;"><a href="${esc(c.link.url)}" class="tf-text" style="color:${t.text};text-decoration:underline;font-weight:600;">${esc(c.link.label)} &#8250;</a></p>`
    : "";
  const footer = [
    c.footerNote ? esc(c.footerNote) : "Du erhältst diese E-Mail, weil du E-Mail-Benachrichtigungen für TIDEFRONT eingeschaltet hast.",
    c.unsubscribeUrl ? `<a href="${esc(c.unsubscribeUrl)}" class="tf-muted" style="color:${t.muted};text-decoration:underline;">${esc(c.unsubscribeLabel ?? "E-Mail-Benachrichtigungen abbestellen")}</a>` : "",
  ].filter(Boolean).join("<br>");

  const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(subject)}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
@media (prefers-color-scheme: dark){
 .tf-page{background:${t.darkPage}!important;} .tf-panel{background:${t.darkPanel}!important;}
 .tf-text{color:${t.darkText}!important;} .tf-muted{color:${t.darkMuted}!important;}
 .tf-head{background:${t.darkPage}!important;} .tf-head-ink{color:${t.darkText}!important;} .tf-head-muted{color:${t.darkMuted}!important;}
 .tf-ink-rule{border-color:${t.darkText}!important;} .tf-facts td{border-color:${t.darkLine}!important;}
 .tf-btn{background:${t.darkAccent}!important;} .tf-btn-a{color:${t.darkAccentText}!important;} .tf-seal{color:${t.darkSeal}!important;}
 .tf-panel{border-color:${t.darkLine}!important;border-top-color:${t.darkText}!important;}
 ${blockDarkCss(t)}
}
@media only screen and (max-width:620px){ .tf-wrap{width:100%!important;} .tf-pad{padding:20px 16px!important;} .tf-h1{font-size:24px!important;line-height:29px!important;} }
@media only screen and (max-width:480px){ .tf-tag{display:none!important;} }
</style></head>
<body class="tf-page" style="margin:0;padding:0;background:${t.page};font-family:${t.font};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(c.preheader ?? c.paragraphs[0] ?? c.heading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="tf-page" style="background:${t.page};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" class="tf-wrap" style="width:600px;max-width:600px;">
<tr><td class="tf-head" style="background:${t.header};padding:6px 4px 12px 4px;font-family:${t.font};">
<span class="tf-head-ink" style="font-family:${t.headingFont};font-size:22px;font-weight:600;letter-spacing:5px;color:${t.headerText};">${esc(t.brand)}</span>
<span class="tf-tag tf-head-muted" style="font-size:12px;color:${t.headerMuted};padding-left:10px;">${esc(t.tagline)}</span>
</td></tr>
<tr><td class="tf-panel tf-pad" style="background:${t.panel};padding:26px 28px 28px 28px;border:1px solid ${t.line};border-top:2px solid ${t.text};border-radius:0;font-family:${t.font};">
<h1 class="tf-text tf-h1" style="margin:0 0 14px 0;font-family:${t.headingFont};font-size:28px;line-height:33px;font-weight:600;letter-spacing:-0.2px;color:${t.text};">${esc(c.heading)}</h1>
${c.paragraphs.map(p).join("\n")}
${blocks}
${facts}
${items}
${button}
${link}
</td></tr>
<tr><td class="tf-muted" style="padding:18px 28px;font-size:12px;line-height:18px;color:${t.muted};font-family:${t.font};" align="center">${footer}</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    t.brand,
    "",
    c.heading,
    "",
    ...c.paragraphs.flatMap((s) => [s, ""]),
    ...(c.blocks ?? []).flatMap((b) => blockText(b)),
    ...(c.facts ?? []).map(([k, v]) => `${k}: ${v}`),
    ...((c.facts ?? []).length ? [""] : []),
    ...(c.items ?? []).map((s) => `- ${s}`),
    ...((c.items ?? []).length ? [""] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.url}`, ""] : []),
    ...(c.link ? [`${c.link.label}: ${c.link.url}`, ""] : []),
    "--",
    c.footerNote ?? "Du erhältst diese E-Mail, weil du E-Mail-Benachrichtigungen für TIDEFRONT eingeschaltet hast.",
    ...(c.unsubscribeUrl ? [`${c.unsubscribeLabel ?? "Abbestellen"}: ${c.unsubscribeUrl}`] : []),
  ].join("\n");

  return { subject, html, text };
}
