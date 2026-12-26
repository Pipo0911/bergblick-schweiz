// Hilfsfunktionen und feste Werte – ohne Abhängigkeiten.

export const $ = (id) => document.getElementById(id);

/** Text für HTML-Strings unschädlich machen. Alles aus APIs läuft hier durch. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Nur http(s)-Links zulassen, sonst null. */
export function safeUrl(u) {
  try {
    const x = new URL(String(u));
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : null;
  } catch { return null; }
}

export const num = (v, d = 0) =>
  v == null || Number.isNaN(Number(v)) ? "–" : Number(v).toLocaleString("de-CH", { maximumFractionDigits: d, minimumFractionDigits: d });
export const pct = (a, b) => (a != null && b ? Math.round((a / b) * 100) : null);
export const signed = (v) => (v > 0 ? "+" : "") + num(v, Math.abs(v) % 1 ? 1 : 0);

export const dateTime = (s, o) =>
  s ? new Date(s).toLocaleString("de-CH", o || { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–";
/** Datum ohne Zeit. Reine Daten ("2026-12-25") werden mittags gelesen, damit keine Zeitzone den Tag verschiebt. */
export const day = (s) =>
  s ? new Date(s.length <= 10 ? s + "T12:00" : s).toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit", year: "numeric" }) : "–";
export const weekday = (s) => new Date(s + "T12:00").toLocaleDateString("de-CH", { weekday: "short", day: "2-digit", month: "2-digit" });
/** Lokales Datum als Schlüssel, nicht toISOString (das wäre UTC). */
export const localKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function bboxOf(points) {
  return points.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [180, 90, -180, -90]);
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const isPhone = () => matchMedia("(max-width: 900px)").matches;

// ---------- Bezeichnungen ----------
export const STATUS_COLOR = { open: "#86efac", closed: "#fca5a5", preparation: "#fcd34d", unknown: "#cbd5e1", no_report: "#cbd5e1" };
export const STATUS_TEXT = { open: "offen", closed: "geschlossen", preparation: "in Vorbereitung", unknown: "unbekannt", no_report: "ohne Meldung" };
export const LIFT_TYPE = {
  gondola: "Gondelbahn", cable_car: "Luftseilbahn", chairlift: "Sesselbahn", chair_lift: "Sesselbahn", drag_lift: "Skilift", "t-bar": "Skilift",
  platter: "Skilift", "j-bar": "Skilift", rope_tow: "Seillift", carpet: "Förderband", magic_carpet: "Förderband", funicular: "Standseilbahn",
  railway: "Bahn", metro: "Metro", mixed_lift: "Kombibahn", other: "Andere",
};
export const LIFT_TYPE_PLURAL = {
  gondola: "Gondelbahnen", cable_car: "Seilbahnen", chairlift: "Sessellifte", drag_lift: "Schlepplifte", carpet: "Förderbänder",
  funicular: "Standseilbahnen", railway: "Bahnen", metro: "Metros", other: "Andere",
};
export const DIFFICULTY = { easy: ["Leicht", "#1f6fd1"], intermediate: ["Mittel", "#d62828"], difficult: ["Schwer", "#111111"], ski_route: ["Skirouten", "#ef8a00"] };
export const SLOPE_COLOR = { blue: "#1f6fd1", red: "#d62828", black: "#111111", yellow: "#ef8a00", orange: "#ef8a00", green: "#2e9e3f" };
export const AVALANCHE = { 1: ["#ccff66", "gering"], 2: ["#ffff00", "mässig"], 3: ["#ff9900", "erheblich"], 4: ["#ff0000", "gross"], 5: ["#a50000", "sehr gross"] };
export const AVALANCHE_PROBLEM = {
  new_snow: "Neuschnee", wind_slab: "Triebschnee", persistent_weak_layers: "Altschnee", wet_snow: "Nassschnee", gliding_snow: "Gleitschnee",
  favourable_situation: "Günstige Situation", no_distinct_avalanche_problem: "Kein ausgeprägtes Problem", cornices: "Wechten",
};
export const SNOW_CONDITION = {
  powder: "Pulverschnee", packed: "Griffig", hard: "Hart", icy: "Vereist", wet: "Nass", slush: "Sulz", spring: "Frühlingsschnee",
  variable: "Unterschiedlich", artificial: "Kunstschnee", crust: "Harsch", heavy: "Schwer",
};
export const WEATHER = {
  0: "Klar", 1: "Überwiegend klar", 2: "Teilweise bewölkt", 3: "Bedeckt", 45: "Nebel", 48: "Raureif-Nebel", 51: "Leichter Niesel", 53: "Niesel",
  55: "Starker Niesel", 56: "Gefrierender Niesel", 57: "Gefrierender Niesel", 61: "Leichter Regen", 63: "Regen", 65: "Starker Regen",
  66: "Gefrierender Regen", 67: "Gefrierender Regen", 71: "Leichter Schneefall", 73: "Schneefall", 75: "Starker Schneefall", 77: "Schneegriesel",
  80: "Regenschauer", 81: "Regenschauer", 82: "Heftige Schauer", 85: "Schneeschauer", 86: "Starke Schneeschauer", 95: "Gewitter",
  96: "Gewitter mit Hagel", 99: "Gewitter mit Hagel",
};
export const WEEKDAY = { mon: "Mo", tue: "Di", wed: "Mi", thu: "Do", fri: "Fr", sat: "Sa", sun: "So" };

export const ICON = {
  star: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
};
