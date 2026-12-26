// Schneeblick – Daten aller Schweizer Skigebiete.
// Quelle: LiftRadar (liftradar.eu, CC BY 4.0); CH-Bedingungen von infosnow und SLF, Wetter von Open-Meteo.
// LiftRadar bittet, jede Datei hoechstens 1x pro Stunde zu lesen – darum wird hier zwischengespeichert.
//   GET ?list=1     -> alle Schweizer Skigebiete (Kurzfassung) + Verbuende
//   GET ?id=zermatt -> alles zu einem Skigebiet
//   GET ?geo=zermatt -> Lifte, Pisten und Umriss aus den LiftRadar-Kartenkacheln
//                        (OpenSkiData / OpenSkiMap.org, © OpenStreetMap-Mitwirkende, ODbL)
const ALLOWED = ["https://pipo0911.github.io", "https://schneeblick.ch", "https://www.schneeblick.ch", "null", "http://localhost", "http://127.0.0.1"];
const UA = "Schneeblick/2.0 (+https://schneeblick.ch; https://github.com/Pipo0911/bergblick-schweiz)";
const LR = "https://liftradar.eu";
const H = 3600_000;

type Entry = { t: number; v: unknown };
const cache = new Map<string, Entry>();
async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.v as T;
  try {
    const v = await fn();
    cache.set(key, { t: Date.now(), v });
    if (cache.size > 400) cache.delete(cache.keys().next().value!);
    return v;
  } catch (e) {
    if (hit) return hit.v as T; // lieber alte Daten als keine
    throw e;
  }
}
async function getJson(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${new URL(url).host} HTTP ${r.status}`);
  return r.json();
}
const opt = (p: Promise<unknown>) => p.catch(() => null);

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

// Kacheln auf Zoom 10, die einen Ausschnitt abdecken
function tilesFor(s: number, w: number, n: number, e: number) {
  const z = 1024, tx = (lon: number) => Math.floor((lon + 180) / 360 * z);
  const ty = (lat: number) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * z); };
  const out: [number, number][] = [];
  for (let x = tx(w); x <= tx(e); x++) for (let y = ty(n); y <= ty(s); y++) out.push([x, y]);
  return out.slice(0, 12);
}
const TILES = "https://tiles.liftradar.eu/ski/v1/";
async function tile(x: number, y: number) {
  return cached(`tile:${x}/${y}`, 24 * H, () => getJson(`${TILES}10/${x}/${y}.json`));
}

// parallele Arrays {time:[],lift:[],status:[]} -> [{time,lift,status}]
function toRows(c: Any): Any[] {
  if (Array.isArray(c)) return c;
  if (!c || !Array.isArray(c.time)) return [];
  return c.time.map((t: string, i: number) => ({ time: t, lift: c.lift?.[i], status: c.status?.[i] }));
}

async function swissList() {
  return cached("list", H, async () => {
    const [idx, grp] = await Promise.all([getJson(`${LR}/json/index.json`), opt(getJson(`${LR}/json/groups.json`))]);
    const resorts = (idx.resorts || []).filter((r: Any) => r?.country === "ch").map((r: Any) => ({
      id: r.id, name: r.name, aliases: r.aliases || [], region: r.region, location: r.location,
      status: r.status, checked_at: r.checked_at, snow: r.snow, lifts: r.lifts, slopes: r.slopes,
      avalanche: r.avalanche, linked_area: r.linked_area || null, ski_region: r.ski_region || null,
    }));
    const groups: Record<string, Any> = {};
    for (const [id, g] of Object.entries((grp as Any)?.groups || {})) {
      const m = ((g as Any).members || []).filter((x: string) => x.startsWith("ch/")).map((x: string) => x.slice(3));
      if (m.length) groups[id] = { name: (g as Any).name, kind: (g as Any).kind, website: (g as Any).website, members: m };
    }
    return { generated_at: idx.generated_at, resorts, groups };
  });
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  const json = (o: unknown, s = 200, maxAge = 600) =>
    new Response(JSON.stringify(o), {
      status: s,
      headers: { ...h, "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}` },
    });

  try {
    const u = new URL(req.url);
    const list = await swissList();
    if (u.searchParams.has("list")) return json(list);

    const gid = u.searchParams.get("geo");
    if (gid !== null) {
      const r = list.resorts.find((x: Any) => x.id === gid);
      if (!r || !r.location) return json({ error: "Unbekanntes Skigebiet" }, 404);
      const out = await cached(`geo:${gid}`, 24 * H, async () => {
        const det: Any = await opt(getJson(`${LR}/json/ch/${gid}.details.json`));
        const pts = [r.location, det?.bottom, det?.top].filter((p: Any) => p && typeof p.lat === "number");
        const la = pts.map((p: Any) => p.lat), lo = pts.map((p: Any) => p.lon), pad = 0.05;
        const s = Math.min(...la) - pad, n = Math.max(...la) + pad, w = Math.min(...lo) - pad * 1.4, e = Math.max(...lo) + pad * 1.4;
        const inBox = (c: number[][]) => c.some((p) => p[1] >= s && p[1] <= n && p[0] >= w && p[0] <= e);
        const key = "ch/" + gid, seen = new Set<string>();
        const lifts: Any[] = [], runs: Any[] = [], areas: Any[] = [];
        const ts = await Promise.all(tilesFor(s, w, n, e).map(([x, y]) => opt(tile(x, y))));
        for (const t of ts as Any[]) {
          if (!t) continue;
          for (const a of t.areas || []) {
            if (a.lr?.id === key && a.outline && !seen.has(a.osm)) { seen.add(a.osm); areas.push({ name: a.name, outline: a.outline }); }
          }
          for (const l of t.lifts || []) {
            if (!l.c || (l.lr !== key && !(l.lr == null && inBox(l.c)))) continue;
            const k = l.osm || JSON.stringify(l.c[0]); if (seen.has(k)) continue; seen.add(k);
            lifts.push({ type: l.type, name: l.name || null, ref: l.ref || null, status: l.status || null, lr: l.lr || null,
              item: l.item ? String(l.item).split("/").pop() : null, tunnel: !!l.tunnel, c: l.c.map((p: number[]) => [p[0], p[1]]) });
          }
          for (const x of t.runs || []) {
            if (!x.c || !(x.uses || []).includes("downhill")) continue;
            if (x.lr !== key && !(x.lr == null && inBox(x.c))) continue;
            const k = x.osm || JSON.stringify(x.c[0]); if (seen.has(k)) continue; seen.add(k);
            runs.push({ d: x.difficulty || null, name: x.name || null, ref: x.ref || null, lr: x.lr || null,
              item: x.item ? String(x.item).split("/").pop() : null, shared: x.shared || null, tunnel: !!x.tunnel, c: x.c });
          }
        }
        return { bbox: [w, s, e, n], lifts, runs, areas };
      });
      return json(out, 200, 3600);
    }

    const id = u.searchParams.get("id") || "";
    if (!/^[a-z0-9-]{2,80}$/.test(id) || !list.resorts.some((r: Any) => r.id === id)) {
      return json({ error: "Unbekanntes Skigebiet" }, 404);
    }
    const out = await cached(`res:${id}`, H, async () => {
      const [report, details, weather, history, liftHist] = await Promise.all([
        getJson(`${LR}/json/ch/${id}.json`),
        opt(getJson(`${LR}/json/ch/${id}.details.json`)),
        opt(getJson(`${LR}/json/ch/${id}.weather.json`)),
        opt(getJson(`${LR}/history/ch/${id}.json`)),
        opt(getJson(`${LR}/history/ch/${id}.lifts.json`)),
      ]);
      // Verlauf: nur die letzten 35 Tage
      let runs: Any = null;
      const hr = (history as Any)?.runs;
      if (hr?.time?.length) {
        const since = Date.now() - 35 * 24 * H;
        const keep = hr.time.map((t: string, i: number) => (Date.parse(t) >= since ? i : -1)).filter((i: number) => i >= 0);
        runs = {};
        for (const k of Object.keys(hr)) runs[k] = keep.map((i: number) => hr[k][i]);
      }
      const d = details as Any, w = weather as Any, lh = liftHist as Any;
      return {
        report,
        lifts: d?.lifts || [],
        slopes: d?.slopes || [],
        bottom: d?.bottom || null,
        top: d?.top || null,
        weather: w ? { fetched_at: w.fetched_at, points: w.points || [] } : null,
        runs,
        liftChanges: lh ? { lifts: lh.lifts || [], changes: toRows(lh.changes).slice(-80) } : null,
      };
    });
    return json(out);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 502, 60);
  }
});
