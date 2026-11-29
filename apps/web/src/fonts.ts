// Schriften selbst ausgeliefert (OFL, @fontsource; kein Google-Abruf zur Laufzeit), nur lateinische Untermenge und
// benötigte Schnitte. Vite legt die woff2-Dateien gehasht unter /assets/ ab; der Service Worker (public/sw.js) cacht
// /assets/ beim ersten Abruf, damit die Schriften auch offline da sind. font-display: swap, Fallbacks in styles.css.
// Hafenpapier (V1): Newsreader für Überschriften (500/600) und Lesetext (400, kursiv für Zwischenzeilen), Inter für Text,
// JetBrains Mono für Zahlen.
import "@fontsource/newsreader/latin-400.css";
import "@fontsource/newsreader/latin-500.css";
import "@fontsource/newsreader/latin-600.css";
import "@fontsource/newsreader/latin-500-italic.css";
import "@fontsource/newsreader/latin-600-italic.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-600.css";
