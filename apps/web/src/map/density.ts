// Karte 2: Pixeldichte der Karte. Früher war die Zeichenfläche auf Auflösung 2 gedeckelt und Schriften fest mit 2
// gerastert – auf iPhones (devicePixelRatio 3) wurde alles um 1,5 hochskaliert und wirkte unscharf.
const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;

/**
 * Zeichnet der Browser WebGL ohne Grafikkarte (SwiftShader, llvmpipe – kopflose Browser, alte Rechner)? Dann zeichnet
 * die Karte in CSS-Pixeln (Dichte 1): jedes Bild kostet dort auf dem Prozessor je Million Pixel rund 60–80 ms, bei
 * 1440 × 900 @2 sonst über 300 ms. localStorage "tf-karte-dichte" = "voll" erzwingt die volle Dichte (Tests), "2" deckelt.
 */
function softwareGl(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|software/i.test(name);
  } catch {
    return false;
  }
}

function resolution(): number {
  if (typeof window === "undefined") return 1;
  const want = localStorage.getItem("tf-karte-dichte");
  const cap = want === "voll" ? 3 : want === "2" ? 2 : softwareGl() ? 1 : 3;
  return Math.min(cap, Math.max(1, dpr));
}

/** Auflösung der Pixi-Zeichenfläche: volle Gerätepixeldichte, höchstens 3 (Speicher, Füllrate). */
export const MAP_RESOLUTION = resolution();

/** Auflösung der Texttexturen: Gerätedichte mal 1,15 (Zeichen wachsen beim Hineinzoomen bis 1,3-fach), mindestens 2. */
export const TEXT_RESOLUTION = Math.min(4, Math.max(2, Math.ceil(Math.min(3, dpr) * 1.15 * 2) / 2));
