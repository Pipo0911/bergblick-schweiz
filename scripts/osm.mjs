// Holt Lift- und Pistenlinien aus OpenStreetMap fuer alle Skigebiete in index.html
// und speichert sie als data/osm/<slug>.json (© OpenStreetMap-Mitwirkende, ODbL).
// Laeuft woechentlich per GitHub Action.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const UA = "Bergblick-Schweiz/1.0 (+https://pipo0911.github.io/bergblick-schweiz/)";
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const km = (a, b, c, d) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * 6371; };

function thin(g) {
  const out = [];
  for (const p of g) {
    const c = [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5];
    const l = out[out.length - 1];
    if (!l || km(l[0], l[1], c[0], c[1]) > 0.025) out.push(c);
  }
  const last = g[g.length - 1], lc = [Math.round(last.lat * 1e5) / 1e5, Math.round(last.lon * 1e5) / 1e5], l = out[out.length - 1];
  if (l[0] !== lc[0] || l[1] !== lc[1]) out.push(lc);
  return out;
}

async function json(url, init = {}) {
  const r = await fetch(url, { ...init, headers: { "User-Agent": UA, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${new URL(url).host} HTTP ${r.status}`);
  return r.json();
}

async function overpass(q) {
  let err = "";
  for (let round = 0; round < 3; round++) {
    for (const host of OVERPASS) {
      try {
        return await json(host, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) });
      } catch (e) { err += `${e.message}; `; await sleep(5000); }
    }
    await sleep(20000);
  }
  throw new Error(err);
}

// Skigebiete aus index.html lesen
const html = readFileSync("index.html", "utf8");
const resorts = [...html.matchAll(/\{n:"([^"]+)",r:"[^"]+",lat:([\d.]+),lon:([\d.]+)/g)].map((m) => ({ n: m[1], lat: +m[2], lon: +m[3] }));
console.log(`${resorts.length} Skigebiete`);

// Tal- und Bergpunkte von LiftRadar fuer einen passenden Ausschnitt
const idx = await json("https://liftradar.eu/json/index.json");
const list = (Array.isArray(idx) ? idx : idx.resorts || idx.items || Object.values(idx)).filter((r) => r?.country === "ch");

mkdirSync("data/osm", { recursive: true });
let ok = 0;
for (const r of resorts) {
  const s = slug(r.n);
  try {
    const near = list.map((x) => ({ ...x, d: km(r.lat, r.lon, x.location?.lat ?? 0, x.location?.lon ?? 0) })).sort((a, b) => a.d - b.d)[0];
    const pts = [{ lat: r.lat, lon: r.lon }];
    if (near && near.d < 20) {
      const det = await json(`https://liftradar.eu/json/ch/${near.id}.details.json`).catch(() => null);
      for (const p of [near.location, det?.bottom, det?.top]) if (p && typeof p.lat === "number") pts.push(p);
    }
    const pad = 0.045, la = pts.map((p) => p.lat), lo = pts.map((p) => p.lon);
    const bb = `(${Math.min(...la) - pad},${Math.min(...lo) - pad * 1.4},${Math.max(...la) + pad},${Math.max(...lo) + pad * 1.4})`;
    const q = `[out:json][timeout:60];(way["aerialway"~"^(cable_car|gondola|mixed_lift|chair_lift|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet)$"]${bb};way["piste:type"="downhill"]${bb};);out tags geom;`;
    const d = await overpass(q);
    const lifts = [], pistes = [];
    for (const x of d.elements || []) {
      if (!(x.geometry?.length > 1)) continue;
      const t = x.tags || {};
      if (t.aerialway) lifts.push({ name: t.name || "", ref: t.ref || null, type: t.aerialway, coords: thin(x.geometry) });
      else {
        const diff = t["piste:difficulty"] || "";
        const route = /freeride|extreme/.test(diff) || t["piste:grooming"] === "backcountry";
        pistes.push({ name: t["piste:name"] || t.name || "", ref: t["piste:ref"] || t.ref || null, d: route ? "route" : diff, coords: thin(x.geometry) });
      }
    }
    writeFileSync(`data/osm/${s}.json`, JSON.stringify({ name: r.n, lifts, pistes, generated: new Date().toISOString().slice(0, 10) }));
    console.log(`${s}: ${lifts.length} Lifte, ${pistes.length} Pisten`);
    ok++;
  } catch (e) {
    console.log(`${s}: FEHLER ${e.message}`);
  }
  await sleep(4000);
}
console.log(`${ok}/${resorts.length} gespeichert`);
if (!ok) process.exit(1);
