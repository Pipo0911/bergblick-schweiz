// Favoriten – im Browser gespeichert (localStorage), pro Gerät.
const KEY = "bergblick-favoriten";
const listeners = new Set();
let favs = new Set();
try { favs = new Set(JSON.parse(localStorage.getItem(KEY) || "[]").filter((x) => typeof x === "string")); } catch { /* privater Modus */ }

export const favorites = {
  has: (id) => favs.has(id),
  get size() { return favs.size; },
  toggle(id) {
    favs.has(id) ? favs.delete(id) : favs.add(id);
    try { localStorage.setItem(KEY, JSON.stringify([...favs])); } catch { /* ohne Speicher nur für diese Sitzung */ }
    listeners.forEach((fn) => fn());
  },
  onChange: (fn) => listeners.add(fn),
};
