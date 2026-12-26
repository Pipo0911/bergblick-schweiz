// Zugriff auf die eigenen Proxys (Supabase Edge Functions).
const BASE = "https://rrydcfjetigzesebghrg.supabase.co/functions/v1";
const DATA = `${BASE}/bergblick-data`;
const CAMS = `${BASE}/bergblick-webcams`;

const memo = new Map(); // Antworten pro Sitzung zwischenspeichern (max. 10 Min.)
const TTL = 10 * 60 * 1000;

async function getJson(url, { timeout = 20000, cache = true } = {}) {
  const hit = cache && memo.get(url);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw Object.assign(new Error(body.error || `HTTP ${res.status}`), { status: res.status });
    if (cache) memo.set(url, { t: Date.now(), v: body });
    return body;
  } catch (e) {
    if (e.name === "AbortError") throw Object.assign(new Error("Zeitüberschreitung"), { status: 0 });
    if (e instanceof TypeError) throw Object.assign(new Error("Keine Verbindung"), { status: 0 });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  list: (fresh = false) => getJson(`${DATA}?list=1`, { cache: !fresh }),
  resort: (id) => getJson(`${DATA}?id=${encodeURIComponent(id)}`),
  // Lifte und Pisten aus OpenStreetMap, als eigene Dateien auf schneeblick.ch (scripts/build-ski-geo.mjs)
  geo: (id) => getJson(`data/geo/${encodeURIComponent(id)}.json`, { timeout: 15000 }),
  // Bild-Links von Windy laufen nach 10 Min. ab, darum hier nicht zwischenspeichern.
  webcams: (lat, lon) => getJson(`${CAMS}?lat=${lat}&lon=${lon}&radius=15`, { cache: false }),
};
