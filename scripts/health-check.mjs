#!/usr/bin/env node
// Prüft täglich, ob Schneeblick und seine Datenquellen funktionieren. Bei einem Fehler endet das Skript mit Code 1,
// die GitHub Action schlägt fehl und GitHub schickt eine Benachrichtigung (zusätzlich wird ein Issue eröffnet).
import { readFile, appendFile } from "node:fs/promises";

const SITE = "https://www.schneeblick.ch";
const API = "https://rrydcfjetigzesebghrg.supabase.co/functions/v1";
const H = { Origin: SITE, "User-Agent": "Schneeblick-Healthcheck (+https://www.schneeblick.ch)" };
const problems = [], ok = [];

async function check(name, fn) {
  try { ok.push(`${name}: ${await fn()}`); } catch (e) { problems.push(`${name}: ${e.message}`); }
}
async function get(url, json = true) {
  const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return json ? r.json() : r.text();
}
const hoursAgo = (iso) => (Date.now() - Date.parse(iso)) / 3600000;

await check("Website", async () => {
  const html = await get(`${SITE}/`, false);
  if (!html.includes("Schneeblick")) throw new Error("Seite enthält «Schneeblick» nicht");
  return "erreichbar";
});
await check("Skigebiete (LiftRadar über Proxy)", async () => {
  const j = await get(`${API}/bergblick-data?list=1`);
  const n = j.resorts?.length || 0;
  if (n < 70) throw new Error(`nur ${n} Skigebiete`);
  const age = j.generated_at ? hoursAgo(j.generated_at) : Infinity;
  if (age > 48) throw new Error(`Daten ${Math.round(age)} Stunden alt`);
  return `${n} Skigebiete, ${Math.round(age)} h alt`;
});
await check("Skigebiet-Details", async () => {
  const j = await get(`${API}/bergblick-data?id=zermatt`);
  if (!j.report?.name) throw new Error("kein Bericht für Zermatt");
  return `Zermatt ok (${j.lifts?.length || 0} Lifte, Wetter ${j.weather ? "ja" : "nein"})`;
});
await check("Webcams (Windy über Proxy)", async () => {
  const j = await get(`${API}/bergblick-webcams?lat=46.02&lon=7.75&radius=15`);
  if (!Array.isArray(j.webcams)) throw new Error(j.error || "keine Webcam-Liste");
  return `${j.webcams.length} Webcams bei Zermatt`;
});
await check("Kartendaten (OpenStreetMap)", async () => {
  const j = JSON.parse(await readFile("data/geo/index.json", "utf8"));
  const days = hoursAgo(j.generated_at) / 24;
  if (days > 40) throw new Error(`zuletzt vor ${Math.round(days)} Tagen gebaut`);
  const live = await get(`${SITE}/data/geo/zermatt.json`);
  if (!live.lifts?.length) throw new Error("zermatt.json ohne Lifte");
  return `vor ${Math.round(days)} Tagen gebaut, Lifte ${j.total?.lifts_matched}/${j.total?.lifts_lr} zugeordnet`;
});

const report = [problems.length ? "## Probleme" : "## Alles in Ordnung", ...problems.map((p) => `- ❌ ${p}`), ...ok.map((o) => `- ✅ ${o}`)].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report + "\n");
if (process.env.REPORT_FILE) await appendFile(process.env.REPORT_FILE, report + "\n");
process.exit(problems.length ? 1 : 0);
