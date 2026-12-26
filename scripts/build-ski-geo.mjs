#!/usr/bin/env node
// Baut die Kartendaten (Lifte, Pisten, Skigebiets-Umrisse) für alle Schweizer Skigebiete
// direkt aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL) und ordnet sie den Liften und
// Pisten aus LiftRadar (CC BY 4.0) zu, damit die Karte den Live-Status zeigen kann.
//
//   node scripts/build-ski-geo.mjs                 -> lädt OSM und LiftRadar, schreibt data/geo/*.json
//   node scripts/build-ski-geo.mjs --osm f.json --lr dir/   (offline, für Tests)
//
// Läuft monatlich als GitHub Action (.github/workflows/ski-geo.yml). Keine Abhängigkeiten, Node >= 20.

import { mkdir, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";

const OUT = "data/geo";
const UA = "Schneeblick/2.0 (+https://www.schneeblick.ch; https://github.com/Pipo0911/bergblick-schweiz)";
const LR = "https://liftradar.eu";
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const CH = [45.75, 5.85, 47.85, 10.6]; // s, w, n, e

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith("--") ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function http(url, opts = {}, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...opts, headers: { "User-Agent": UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(opts.timeout || 60000) });
      if (!r.ok) throw new Error(`${new URL(url).host} HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(5000 * i);
    }
  }
}

/* ---------- OpenStreetMap ---------- */
async function loadOsm() {
  if (args.osm) return JSON.parse(await readFile(args.osm, "utf8"));
  const bb = CH.join(",");
  const q = `[out:json][timeout:600][maxsize:1073741824];
(
  way["aerialway"]["aerialway"!~"^(goods|pylon|station|zip_line|canopy)$"](${bb});
  way["railway"="funicular"](${bb});
  way["piste:type"="downhill"](${bb});
  relation["piste:type"="downhill"](${bb});
  way["landuse"="winter_sports"](${bb});
  relation["landuse"="winter_sports"](${bb});
);
out geom;`;
  let last;
  for (const url of OVERPASS) {
    try {
      console.log(`OSM: frage ${new URL(url).host} …`);
      return await http(url, { method: "POST", body: new URLSearchParams({ data: q }), timeout: 900000 }, 2);
    } catch (e) { last = e; console.warn(`  fehlgeschlagen: ${e.message}`); }
  }
  throw last;
}

/* ---------- LiftRadar ---------- */
async function loadLiftRadar() {
  if (args.lr) {
    const idx = JSON.parse(await readFile(join(args.lr, "index.json"), "utf8"));
    const det = {};
    for (const r of idx.resorts) {
      try { det[r.id] = JSON.parse(await readFile(join(args.lr, `${r.id}.details.json`), "utf8")); } catch { /* fehlt */ }
    }
    return { resorts: idx.resorts.filter((r) => r.country === "ch"), det };
  }
  const idx = await http(`${LR}/json/index.json`);
  const resorts = idx.resorts.filter((r) => r.country === "ch" && r.location);
  const det = {};
  for (const r of resorts) {
    try { det[r.id] = await http(`${LR}/json/ch/${r.id}.details.json`); } catch (e) { console.warn(`  ${r.id}: ${e.message}`); }
    await sleep(400); // freundlich bleiben
  }
  return { resorts, det };
}

/* ---------- Geometrie ---------- */
const R = 6371000, rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const lineLength = (c) => c.reduce((s, p, i) => (i ? s + dist(c[i - 1], p) : 0), 0);
function simplify(c, tol = 0.00003) { // Douglas-Peucker in Grad (~3 m)
  if (c.length < 3) return c;
  const sq = (p, a, b) => {
    let [x, y] = a; let dx = b[0] - x, dy = b[1] - y;
    if (dx || dy) { const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy); if (t > 1) { x = b[0]; y = b[1]; } else if (t > 0) { x += dx * t; y += dy * t; } }
    dx = p[0] - x; dy = p[1] - y; return dx * dx + dy * dy;
  };
  const keep = new Uint8Array(c.length); keep[0] = keep[c.length - 1] = 1;
  const stack = [[0, c.length - 1]];
  while (stack.length) {
    const [f, l] = stack.pop(); let max = 0, idx = 0;
    for (let i = f + 1; i < l; i++) { const d = sq(c[i], c[f], c[l]); if (d > max) { max = d; idx = i; } }
    if (max > tol * tol) { keep[idx] = 1; stack.push([f, idx], [idx, l]); }
  }
  return c.filter((_, i) => keep[i]);
}
const round = (c) => c.map((p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5]);
const mid = (c) => c[Math.floor(c.length / 2)];
const inBox = (p, b) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const geomOf = (el) => (el.geometry || []).map((g) => [g.lon, g.lat]);

/* ---------- Namen vergleichen ---------- */
const STOP = new Set(["sesselbahn", "sessellift", "skilift", "gondelbahn", "gondel", "luftseilbahn", "seilbahn", "bahn", "lift", "telesiege", "telecabine",
  "teleski", "telepherique", "funivia", "seggiovia", "sciovia", "cabinovia", "chairlift", "gondola", "piste", "abfahrt", "de", "du", "des", "la", "le", "les",
  "der", "die", "das", "und", "et", "the", "of", "kids", "express", "funicular", "standseilbahn", "er", "4er", "6er", "8er", "2er", "3er"]);
// "A2 • Sunnegga - Blauherd" -> { code: "a2", rest: "Sunnegga - Blauherd" }; "100 Gendusas" -> { code: "100", ... }
function splitCode(s) {
  const m = String(s || "").match(/^\s*([A-Za-z]{0,2}\d{1,3}[a-z]?)\s*(?:[•·:.\-–]\s*|\s+)(.+)$/);
  return m ? { code: m[1].toLowerCase(), rest: m[2] } : { code: null, rest: String(s || "") };
}
function tokens(s) {
  s = splitCode(s).rest;
  return new Set(String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ")
    .map((t) => { const x = t.replace(/(ski)?(lift|bahn|sessel)$/, ""); return x.length >= 4 ? x : t; })
    .filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+er$/.test(t)));
}
function nameScore(a, b) {
  const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t) || (t.length >= 5 && [...B].some((u) => u.length >= 5 && (u.startsWith(t) || t.startsWith(u))))) inter++;
  return inter / Math.min(A.size, B.size);
}
const LIFT_GROUP = (t) => {
  t = String(t || "").replace("chairlift", "chair_lift");
  if (["drag_lift", "t-bar", "j-bar", "platter", "rope_tow"].includes(t)) return "drag";
  if (["magic_carpet", "carpet"].includes(t)) return "carpet";
  if (["gondola", "mixed_lift"].includes(t)) return "gondola";
  return t; // cable_car, chair_lift, funicular
};
const LIFT_TYPES = new Set(["cable_car", "gondola", "mixed_lift", "chair_lift", "drag_lift", "t-bar", "j-bar", "platter", "rope_tow", "magic_carpet", "funicular"]);
const OSM_DIFF_TO_LR = { novice: "easy", easy: "easy", intermediate: "intermediate", advanced: "difficult", expert: "difficult", freeride: "ski_route", extreme: "ski_route" };

/* ---------- Zuordnung ---------- */
function matchLifts(osmLifts, lrLifts) {
  const pairs = [];
  for (const o of osmLifts) for (const l of lrLifts) {
    const typeOk = LIFT_GROUP(o.type) === LIFT_GROUP(l.type);
    const len = l.map_length_m || l.length_m;
    // LiftRadar misst schräg, OSM waagrecht: Verhältnis 0.9 … 1.3 ist plausibel
    const ratio = len && o.len ? len / o.len : null;
    const lenScore = ratio ? Math.max(0, 1 - Math.abs(Math.log(ratio / 1.08)) / 0.2) : 0;
    const lenBad = ratio && (ratio < 0.75 || ratio > 1.6);
    const ns = Math.max(nameScore(o.name, l.name), o.ref && splitCode(l.name).code === String(o.ref).toLowerCase() ? 0.8 : 0);
    let score = ns * 0.55 + lenScore * 0.45 + (typeOk ? 0.15 : -0.4);
    if (lenBad && ns < 0.99) score -= 0.4; // bei eindeutigem Namen zählt die (manchmal falsche) Länge nicht
    if (score >= 0.6) pairs.push([score, o, l]);
  }
  pairs.sort((a, b) => b[0] - a[0]);
  const usedO = new Set(), usedL = new Set();
  for (const [, o, l] of pairs) {
    if (usedO.has(o) || usedL.has(l.id)) continue;
    usedO.add(o); usedL.add(l.id); o.item = l.id;
  }
  return usedL.size;
}
function matchRuns(osmRuns, lrSlopes) {
  const lr = lrSlopes.map((x) => ({ x, code: (x.ref ? String(x.ref) : splitCode(x.name).code || "").toLowerCase() || null }));
  let n = 0;
  for (const o of osmRuns) {
    const oref = o.ref ? String(o.ref).toLowerCase() : null;
    let best = null, bestS = 0;
    for (const { x, code } of lr) {
      const refOk = oref && code && oref === code;
      const ns = nameScore(o.name, x.name);
      const diffOk = o.d && OSM_DIFF_TO_LR[o.d] === x.difficulty;
      const sc = (refOk ? 0.55 : 0) + ns * 0.5 + (diffOk ? 0.15 : 0) - (oref && code && !refOk ? 0.3 : 0);
      if (sc > bestS) { bestS = sc; best = x; }
    }
    if (best && bestS >= 0.65) { o.item = best.id; n++; }
  }
  return n;
}

// Zerstückelte Lift-Ways mit gleichem Namen und Typ zu einer Linie zusammenfügen
function mergeLifts(list) {
  const near = (a, b) => dist(a, b) < 8;
  const out = [], groups = new Map();
  for (const l of list) {
    if (!l.name) { out.push(l); continue; }
    const k = `${l.type}|${l.name}`; (groups.get(k) || groups.set(k, []).get(k)).push(l);
  }
  for (const g of groups.values()) {
    const rest = [...g];
    while (rest.length) {
      let cur = rest.shift(), c = [...cur.c], grown = true;
      while (grown) {
        grown = false;
        for (let i = 0; i < rest.length; i++) {
          const o = rest[i].c;
          if (near(c.at(-1), o[0])) c = c.concat(o.slice(1));
          else if (near(c.at(-1), o.at(-1))) c = c.concat([...o].reverse().slice(1));
          else if (near(c[0], o.at(-1))) c = o.concat(c.slice(1));
          else if (near(c[0], o[0])) c = [...o].reverse().concat(c.slice(1));
          else continue;
          rest.splice(i, 1); grown = true; break;
        }
      }
      out.push({ ...cur, c, len: lineLength(c) });
    }
  }
  return out;
}

/* ---------- Ablauf ---------- */
const osm = await loadOsm();
const els = osm.elements || [];
console.log(`OSM: ${els.length} Elemente`);

const lifts = [], runs = [], areas = [];
for (const el of els) {
  const t = el.tags || {};
  if (el.type === "way" && (t.aerialway || t.railway === "funicular")) {
    if (!LIFT_TYPES.has(t.railway === "funicular" ? "funicular" : t.aerialway)) continue;
    const c = geomOf(el); if (c.length < 2) continue;
    lifts.push({ osm: `w${el.id}`, type: t.railway === "funicular" ? "funicular" : t.aerialway, name: t.name || null, ref: t.ref || null,
      tunnel: t.tunnel === "yes" || t.layer < 0, c, len: lineLength(c) });
  } else if (t["piste:type"] === "downhill") {
    const base = { d: t["piste:difficulty"] || null, name: t["piste:name"] || t.name || null, ref: t["piste:ref"] || t.ref || null };
    if (el.type === "way") {
      const c = geomOf(el); if (c.length < 2) continue;
      if (t.area === "yes" || (c.length > 3 && c[0][0] === c.at(-1)[0] && c[0][1] === c.at(-1)[1] && !t["piste:difficulty"])) continue; // Pistenflächen auslassen
      runs.push({ osm: `w${el.id}`, ...base, tunnel: t.tunnel === "yes", c });
    } else if (el.type === "relation") {
      for (const m of el.members || []) {
        if (m.type !== "way" || !m.geometry) continue;
        const c = m.geometry.map((g) => [g.lon, g.lat]); if (c.length < 2) continue;
        runs.push({ osm: `r${el.id}w${m.ref}`, ...base, tunnel: false, c });
      }
    }
  } else if (t.landuse === "winter_sports") {
    if (el.type === "way") {
      const c = geomOf(el); if (c.length >= 4) areas.push({ name: t.name || null, outline: [[round(simplify(c, 0.0001))]] });
    } else if (el.type === "relation") {
      const rings = (el.members || []).filter((m) => m.role === "outer" && m.geometry).map((m) => m.geometry.map((g) => [g.lon, g.lat]))
        .filter((c) => c.length >= 4 && c[0][0] === c.at(-1)[0] && c[0][1] === c.at(-1)[1]);
      if (rings.length) areas.push({ name: t.name || null, outline: rings.map((r) => [round(simplify(r, 0.0001))]) });
    }
  }
}
// Pisten-Ways, die auch als Relation vorkommen, nur einmal behalten (Relation hat die besseren Namen)
const liftsM = mergeLifts(lifts);
const relWays = new Set(runs.filter((r) => r.osm.startsWith("r")).map((r) => "w" + r.osm.split("w")[1]));
const runsU = runs.filter((r) => !(r.osm.startsWith("w") && relWays.has(r.osm) && !r.name));
console.log(`OSM: ${liftsM.length} Lifte, ${runsU.length} Pistenstücke, ${areas.length} Skigebiets-Flächen`);

const { resorts, det } = await loadLiftRadar();
console.log(`LiftRadar: ${resorts.length} Schweizer Skigebiete`);

await mkdir(OUT, { recursive: true });
for (const f of await readdir(OUT)) if (f.endsWith(".json")) await rm(join(OUT, f));

const stats = [];
for (const r of resorts) {
  const d = det[r.id] || {};
  const pts = [r.location, d.bottom, d.top].filter((p) => p && typeof p.lat === "number");
  if (!pts.length) continue;
  const boxAround = (pad) => [Math.min(...pts.map((p) => p.lon)) - pad * 1.4, Math.min(...pts.map((p) => p.lat)) - pad,
    Math.max(...pts.map((p) => p.lon)) + pad * 1.4, Math.max(...pts.map((p) => p.lat)) + pad];
  const bbox = boxAround(0.05), search = boxAround(0.13); // gesucht wird weiträumig (grosse Verbunde), gezeigt nur das Gebiet
  const L = liftsM.filter((l) => l.c.some((p) => inBox(p, search))).map((l) => ({ ...l, item: null }));
  const P = runsU.filter((x) => x.c.some((p) => inBox(p, search))).map((x) => ({ ...x, item: null }));
  const nl = matchLifts(L, d.lifts || []);
  const np = matchRuns(P, d.slopes || []);
  // Zum Skigebiet gehört, was zugeordnet ist oder in der Nähe der zugeordneten Lifte liegt
  const own = L.filter((l) => l.item).flatMap((l) => l.c);
  const ob = own.length ? [Math.min(...own.map((p) => p[0])) - 0.006, Math.min(...own.map((p) => p[1])) - 0.004,
    Math.max(...own.map((p) => p[0])) + 0.006, Math.max(...own.map((p) => p[1])) + 0.004] : bbox;
  const key = `ch/${r.id}`;
  const show = [Math.min(bbox[0], ob[0]), Math.min(bbox[1], ob[1]), Math.max(bbox[2], ob[2]), Math.max(bbox[3], ob[3])];
  const shown = (x) => x.item || x.c.some((p) => inBox(p, show));
  const out = {
    generated_at: new Date().toISOString(),
    source: "© OpenStreetMap-Mitwirkende, ODbL – zugeordnet zu LiftRadar (CC BY 4.0)",
    bbox: show,
    lifts: L.filter(shown).map((l) => ({ type: l.type, name: l.name, ref: l.ref, lr: l.item || inBox(mid(l.c), ob) ? key : null, item: l.item, tunnel: l.tunnel, c: round(simplify(l.c)) })),
    runs: P.filter(shown).map((x) => ({ d: x.d, name: x.name, ref: x.ref, lr: x.item || inBox(mid(x.c), ob) ? key : null, item: x.item, tunnel: x.tunnel, c: round(simplify(x.c)) })),
    areas: areas.filter((a) => { const ps = a.outline.flat(2); const ab = [Math.min(...ps.map((p) => p[0])), Math.min(...ps.map((p) => p[1])), Math.max(...ps.map((p) => p[0])), Math.max(...ps.map((p) => p[1]))];
      return ab[0] <= ob[2] && ab[2] >= ob[0] && ab[1] <= ob[3] && ab[3] >= ob[1] && own.some((p) => inBox(p, ab)); }),
  };
  await writeFile(join(OUT, `${r.id}.json`), JSON.stringify(out));
  const usedIds = new Set(L.map((l) => l.item).filter(Boolean));
  const unmatched = (d.lifts || []).filter((l) => !usedIds.has(l.id)).map((l) => ({ id: l.id, name: l.name, type: l.type, len: l.map_length_m || l.length_m || null }));
  const freeOsm = L.filter((l) => !l.item).map((l) => ({ name: l.name, type: l.type, len: Math.round(l.len) }));
  stats.push({ id: r.id, lifts_osm: L.length, lifts_lr: (d.lifts || []).length, lifts_matched: nl, runs_osm: P.length, runs_lr: (d.slopes || []).length, runs_matched: np,
    unmatched_lifts: unmatched, unmatched_osm_lifts: freeOsm.slice(0, 40),
    slope_sample: (d.slopes || []).slice(0, 6).map((x) => ({ name: x.name, ref: x.ref, difficulty: x.difficulty })),
    osm_run_sample: P.filter((x) => x.name || x.ref).slice(0, 6).map((x) => ({ name: x.name, ref: x.ref, d: x.d })) });
}
const sum = (k) => stats.reduce((s, x) => s + x[k], 0);
await writeFile(join(OUT, "index.json"), JSON.stringify({
  generated_at: new Date().toISOString(),
  source: "© OpenStreetMap-Mitwirkende, ODbL; Lift-/Pisten-Zuordnung zu LiftRadar (CC BY 4.0)",
  resorts: stats,
}, null, 1));
console.log(`Fertig: ${stats.length} Skigebiete, Lifte zugeordnet ${sum("lifts_matched")}/${sum("lifts_lr")}, Pistenstücke zugeordnet ${sum("runs_matched")}/${sum("runs_osm")}`);
