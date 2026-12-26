// Anlagenstatus pro Skigebiet fuer Bergblick Schweiz.
// Status: LiftRadar (liftradar.eu, CC BY 4.0, Quelle der CH-Daten: infosnow)
// Liftverlaeufe: OpenStreetMap via Overpass (ODbL)
// GET ?lat=46.02&lon=7.75  -> naechstes Schweizer Skigebiet bei LiftRadar
const ALLOWED = ["https://pipo0911.github.io", "null", "http://localhost", "http://127.0.0.1"];
const UA = "Bergblick-Schweiz/1.0 (+https://pipo0911.github.io/bergblick-schweiz/)";
const LR = "https://liftradar.eu";
const H = 3600_000;
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

type Entry = { t: number; v: unknown };
const cache = new Map<string, Entry>();
async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.v as T;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  if (cache.size > 300) cache.delete(cache.keys().next().value!);
  return v;
}
async function getJson(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { "User-Agent": UA, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${new URL(url).host} HTTP ${r.status}`);
  return r.json();
}

function cors(origin: string | null) {
  const ok = origin && ALLOWED.some((a) => origin === a || origin.startsWith(a + ":"));
  return {
    "Access-Control-Allow-Origin": ok ? origin! : "https://pipo0911.github.io",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
}

// deno-lint-ignore no-explicit-any
type Any = any;
const km = (a: number, b: number, c: number, d: number) => {
  const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

// Schweizer Skigebiete aus dem LiftRadar-Index (24 h gecacht)
async function swissResorts(): Promise<Any[]> {
  return cached("index", 24 * H, async () => {
    const idx = await getJson(`${LR}/json/index.json`);
    const list: Any[] = Array.isArray(idx) ? idx : (idx.resorts || idx.items || Object.values(idx));
    return list
      .filter((r: Any) => r && r.country === "ch")
      .map((r: Any) => ({ id: r.id, name: r.name, lat: r.location?.lat ?? r.lat, lon: r.location?.lon ?? r.lon }));
  });
}

// Namen vergleichbar machen: Stationsnamen behalten, Bahntypen weglassen
const STOP = new Set(["sesselbahn","gondelbahn","luftseilbahn","seilbahn","skilift","schlepplift","bahn","lift",
  "express","sb","gb","lsb","lb","sl","kb","kabinenbahn","pendelbahn","standseilbahn","funicular","telecabine",
  "telesiege","teleski","telepherique","seggiovia","sciovia","cabinovia","funivia","the","und","de","du","la","le",
  "des","di","il","zum","zur","am","im","auf","nach","bis","sektion","sektor","er","plus","neu","new","alt"]);
function tokens(s: string): Set<string> {
  return new Set(
    (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u")
      .split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w)),
  );
}
function score(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / Math.min(a.size, b.size);
}
const refOf = (name: string) => (name.match(/^\s*([A-Z0-9]{1,4})\s*[•·\-–]/) || [])[1] || null;

async function osmLifts(s: number, w: number, n: number, e: number): Promise<Any[]> {
  const key = `osm:${s.toFixed(2)},${w.toFixed(2)},${n.toFixed(2)},${e.toFixed(2)}`;
  return cached(key, 24 * H, async () => {
    const q = `[out:json][timeout:25];way["aerialway"~"^(cable_car|gondola|mixed_lift|chair_lift|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet)$"](${s},${w},${n},${e});out tags geom;`;
    let d: Any = null, err = "";
    for (const host of OVERPASS) {
      try {
        d = await getJson(host, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "data=" + encodeURIComponent(q),
          signal: AbortSignal.timeout(20000),
        });
        break;
      } catch (e) { err += (err ? "; " : "") + String((e as Error).message || e); }
    }
    if (!d) throw new Error(err);
    return (d.elements || []).filter((x: Any) => x.geometry?.length > 1).map((x: Any) => ({
      osm: x.id,
      name: x.tags?.name || "",
      ref: x.tags?.ref || null,
      type: x.tags?.aerialway,
      coords: x.geometry.map((p: Any) => [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5]),
    }));
  });
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  const json = (o: unknown, s = 200) =>
    new Response(JSON.stringify(o), {
      status: s,
      headers: { ...h, "Content-Type": "application/json", "Cache-Control": "public, max-age=600" },
    });

  try {
    const u = new URL(req.url);
    const lat = Number(u.searchParams.get("lat")), lon = Number(u.searchParams.get("lon"));
    if (!(lat >= 45.7 && lat <= 47.9 && lon >= 5.8 && lon <= 10.6)) return json({ error: "Nur Koordinaten in der Schweiz" }, 400);

    const resorts = await swissResorts();
    let near: Any = resorts
      .filter((r) => typeof r.lat === "number")
      .map((r) => ({ ...r, d: km(lat, lon, r.lat, r.lon) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > 20) {
      // Rueckfall: nach Namen suchen (?name=Zermatt)
      const nt = tokens(u.searchParams.get("name") || "");
      const byName = resorts.map((r) => ({ ...r, s: score(nt, tokens(r.name)) })).sort((a, b) => b.s - a.s)[0];
      near = byName && byName.s >= 0.5 ? byName : null;
    }
    if (!near) return json({ error: "Kein Skigebiet mit Anlagendaten gefunden" }, 404);

    const st = await cached(`res:${near.id}`, H, async () => {
      const [rep, det] = await Promise.all([
        getJson(`${LR}/json/ch/${near.id}.json`),
        getJson(`${LR}/json/ch/${near.id}.details.json`).catch(() => null),
      ]);
      const lifts: Any[] = (det?.lifts || []).map((l: Any) => ({
        name: l.name, type: l.type, status: l.status || "unknown", ref: l.ref || refOf(l.name || ""),
      }));
      const pts = [rep.location, det?.bottom, det?.top].filter((p: Any) => p && typeof p.lat === "number");
      return {
        id: near.id,
        name: rep.name,
        status: rep.status,
        open: rep.lifts?.open ?? lifts.filter((l) => l.status === "open").length,
        total: rep.lifts?.total ?? lifts.length,
        slopes: rep.slopes ? { open: rep.slopes.open, total: rep.slopes.total } : null,
        updated: rep.lifts_updated_at || rep.fetched_at || null,
        lifts,
        pts,
        sources: (rep.source_details?.conditions || []).map((s: Any) => s.url).filter(Boolean),
      };
    });

    // Liftlinien (24 h gecacht) und Zuordnung zum Status
    let geo: Any[] = [], geoError: string | null = null;
    if (st.pts.length) {
      const la = st.pts.map((p: Any) => p.lat), lo = st.pts.map((p: Any) => p.lon);
      const pad = 0.045;
      try {
        const osm = await osmLifts(Math.min(...la) - pad, Math.min(...lo) - pad * 1.4, Math.max(...la) + pad, Math.max(...lo) + pad * 1.4);
        const lt = st.lifts.map((l: Any) => tokens(l.name));
        geo = osm.map((o) => {
          const ot = tokens(o.name);
          let best = -1, bs = 0;
          st.lifts.forEach((l: Any, i: number) => {
            let s = score(ot, lt[i]);
            if (o.ref && l.ref && String(o.ref).toUpperCase() === String(l.ref).toUpperCase()) s = Math.max(s, 0.9);
            if (s > bs) { bs = s; best = i; }
          });
          const m = bs >= 0.5 ? st.lifts[best] : null;
          return { name: o.name || m?.name || "", type: o.type, status: m ? m.status : "unknown", matched: !!m, li: m ? best : null, coords: o.coords };
        });
      } catch (e) { geoError = String((e as Error).message || e); }
    }
    const { pts: _p, ...rest } = st;
    const out = { ...rest, geo, geoError };
    return json(out);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 502);
  }
});
