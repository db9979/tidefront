// Schriften selbst ausgeliefert (OFL, @fontsource; kein Google-Abruf zur Laufzeit), nur lateinische Untermenge und
// benötigte Schnitte. Vite legt die woff2-Dateien gehasht unter /assets/ ab; der Service Worker (public/sw.js) cacht
// /assets/ beim ersten Abruf, damit die Schriften auch offline da sind. font-display: swap, Fallbacks in styles.css.
// Seekarte 2.0: Fraunces für Überschriften (600/700), IBM Plex Sans für Text, IBM Plex Mono für Zahlen.
import "@fontsource/fraunces/latin-600.css";
import "@fontsource/fraunces/latin-700.css";
import "@fontsource/fraunces/latin-600-italic.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
