// Detailansicht eines Skigebiets: Kopf, Tabs und alle Abschnitte.
import {
  $, esc, num, pct, signed, safeUrl, dateTime, day, weekday, localKey, isPhone, ICON,
  STATUS_COLOR, STATUS_TEXT, LIFT_TYPE, LIFT_TYPE_PLURAL, DIFFICULTY, SLOPE_COLOR, AVALANCHE, AVALANCHE_PROBLEM, SNOW_CONDITION, WEATHER, WEEKDAY,
} from "./util.js?v=20261226-3";
import { favorites } from "./favorites.js?v=20261226-3";

const TABS = [["overview", "Übersicht"], ["weather", "Wetter"], ["lifts", "Lifte & Pisten", "Lifte"], ["history", "Verlauf"], ["webcams", "Webcams"]];
const LIFT_ICON = {
  cable: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4l18 4M12 6v4"/><rect x="6" y="10" width="12" height="10" rx="2"/><path d="M6 15h12"/></svg>',
  chair: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4l18 4M12 6v6"/><path d="M7 12h10v4H7zM8 16v4M16 16v4"/></svg>',
  drag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5l18 4M12 7v9M8 16h8"/></svg>',
  slope: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20L21 6"/><path d="M8 18l2-3M14 13l2-3"/></svg>',
};
const liftIcon = (t) => (/gondola|cable_car|funicular|railway|metro|mixed/.test(t) ? LIFT_ICON.cable : /chair/.test(t) ? LIFT_ICON.chair : LIFT_ICON.drag);

let el = {}, cb = {}, state = null, ui = { tab: "overview", elev: 2, liftFilter: "all", slopeFilter: "all", selected: null };
let chartObserver;

export function initResort(callbacks) {
  cb = callbacks;
  el = { panel: $("panel"), ph: $("ph"), tabs: $("tabs"), pb: $("pb") };
  el.tabs.addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) setTab(b.dataset.tab, true); });
  el.tabs.addEventListener("keydown", onTabKey);
  el.ph.addEventListener("click", (e) => {
    if (e.target.closest("[data-act=close]")) cb.close();
    if (e.target.closest("[data-act=fav]") && state) favorites.toggle(state.resort.id);
  });
  el.pb.addEventListener("click", onBodyClick);
  favorites.onChange(updateFavButton);
  chartObserver = new ResizeObserver(() => drawChart());
  chartObserver.observe(el.pb);
}

/* ---------- Öffnen, Laden, Fehler ---------- */
export function show(resort) {
  state = { resort, detail: null, geo: null };
  ui.liftFilter = ui.slopeFilter = "all"; ui.selected = null;
  el.panel.inert = false; el.panel.classList.add("open");
  renderHead();
  renderTabs();
  el.pb.innerHTML = '<div class="skeleton" aria-label="Wird geladen"><i></i><i></i><i></i><i></i></div>';
  el.pb.scrollTop = 0;
}
export function hide() { el.panel.classList.remove("open"); el.panel.inert = true; state = null; }
export function setDetail(detail, geo) {
  if (!state) return;
  state.detail = detail; state.geo = geo;
  renderHead(); renderTabs(); renderBody();
}
export function setGeo(geo) {
  if (!state) return;
  state.geo = geo;
  if (ui.tab === "lifts") renderSection("lifts");
}
export function showError(msg, retry) {
  el.pb.innerHTML = `<div class="card" role="alert"><h3>Daten nicht verfügbar</h3><p class="note" style="margin:6px 0 12px">${esc(msg)}. Bitte versuchen Sie es in einigen Minuten erneut.</p><button class="btn primary" type="button">Erneut laden</button></div>`;
  el.pb.querySelector("button").addEventListener("click", retry, { once: true });
}
export function focusTitle() { $("resortTitle")?.focus({ preventScroll: true }); }

function updateFavButton() {
  const b = el.ph.querySelector("[data-act=fav]");
  if (!b || !state) return;
  const on = favorites.has(state.resort.id);
  b.setAttribute("aria-pressed", on);
  b.setAttribute("aria-label", on ? "Aus Favoriten entfernen" : "Zu Favoriten hinzufügen");
}

/* ---------- Kopf ---------- */
function renderHead() {
  const r = state.resort, R = state.detail?.report;
  const status = R?.status || r.status, fav = favorites.has(r.id);
  el.ph.innerHTML = `
    <div class="ph-title"><h2 id="resortTitle" tabindex="-1">${esc(R?.name || r.name)}</h2></div>
    <div class="ph-actions">
      <button class="iconbtn fav" data-act="fav" aria-pressed="${fav}" aria-label="${fav ? "Aus Favoriten entfernen" : "Zu Favoriten hinzufügen"}" title="Favorit">${ICON.star}</button>
      <button class="iconbtn" data-act="close" aria-label="Schliessen" title="Schliessen">${ICON.close}</button>
    </div>
    ${R?.aliases?.length ? `<div class="ph-alias">Auch bekannt als ${esc(R.aliases.join(" · "))}</div>` : ""}
    <div class="ph-meta">
      <span class="status ${esc(status)}">${esc(STATUS_TEXT[status] || status)}</span>
      <span>${esc(R?.region || r.region || "")} · Schweiz</span>
      ${R ? `<span class="opt">Geprüft ${esc(dateTime(R.fetched_at))}</span>` : ""}
      ${R?.lifts_updated_at ? `<span class="opt">Meldung Bergbahn ${esc(dateTime(R.lifts_updated_at))}</span>` : ""}
    </div>`;
}

// Englische Standard-Bezeichnungen der Messpunkte eindeutschen
const STATION_NAMES = { "in the ski area above": "Im Skigebiet oben", "in the ski area below": "Im Skigebiet unten", "in the ski area": "Im Skigebiet",
  "summit": "Gipfel", "valley": "Tal", "mountain": "Berg", "middle station": "Mittelstation", "top station": "Bergstation", "valley station": "Talstation" };
const stationName = (n) => STATION_NAMES[String(n || "").trim().toLowerCase()] || n || "–";

/* ---------- Tabs ---------- */
function renderTabs() {
  el.tabs.innerHTML = TABS.map(([k, l, short]) =>
    `<button role="tab" id="tab-${k}" data-tab="${k}" aria-controls="sec-${k}" aria-selected="${ui.tab === k}" tabindex="${ui.tab === k ? 0 : -1}">${short ? `<span class="l-long">${l}</span><span class="l-short" aria-hidden="true">${short}</span>` : l}</button>`).join("");
}
function setTab(k, userAction) {
  ui.tab = k;
  el.tabs.querySelectorAll("[role=tab]").forEach((t) => {
    const on = t.dataset.tab === k; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
    if (on) t.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  el.pb.querySelectorAll(".sec").forEach((s) => { s.hidden = s.id !== `sec-${k}`; });
  el.tabs.querySelector(`[data-tab="${k}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (userAction) el.pb.scrollTop = 0;
  if (k === "history") requestAnimationFrame(drawChart);
  if (k === "webcams" && state?.detail) cb.needCams?.();
}
function onTabKey(e) {
  const i = TABS.findIndex(([k]) => k === ui.tab);
  const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
  if (next == null) return;
  e.preventDefault();
  const k = TABS[(next + TABS.length) % TABS.length][0];
  setTab(k, true);
  el.tabs.querySelector(`[data-tab="${k}"]`).focus();
}

/* ---------- Inhalt ---------- */
function renderBody() {
  el.pb.innerHTML = TABS.map(([k]) => `<section class="sec" id="sec-${k}" role="tabpanel" aria-labelledby="tab-${k}"${ui.tab === k ? "" : " hidden"}></section>`).join("");
  TABS.forEach(([k]) => renderSection(k));
  if (ui.tab === "history") requestAnimationFrame(drawChart);
}
function renderSection(k) {
  const s = $(`sec-${k}`);
  if (!s) return;
  s.innerHTML = { overview, weather, lifts, history, webcams }[k]();
  if (k === "history") requestAnimationFrame(drawChart);
  if (k === "webcams") fillCams();
}

function sinceYesterday() {
  const R = state.detail.report, u = state.detail.runs;
  if (!u?.time?.length) return null;
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  let i = -1;
  u.time.forEach((t, k) => { if (Date.parse(t) < midnight.getTime()) i = k; });
  if (i < 0) return null;
  return { lifts: (R.lifts?.open ?? 0) - (u.lifts_open[i] ?? 0), slopes: (R.slopes?.open ?? 0) - (u.slopes_open[i] ?? 0), km: (R.slopes?.open_km ?? 0) - (u.slopes_open_km[i] ?? 0) };
}

function overview() {
  const D = state.detail, R = D.report, L = R.lifts || {}, S = R.slopes || {}, N = R.snow || {}, A = R.avalanche, sy = sinceYesterday();
  const pL = pct(L.open, L.total), kmOk = S.open_km != null && S.total_km, pS = kmOk ? pct(S.open_km, S.total_km) : pct(S.open, S.total);
  const P = D.weather?.points, eTop = P?.[P.length - 1]?.elevation_m ?? D.top?.elevation_m, eBot = P?.[0]?.elevation_m ?? D.bottom?.elevation_m;
  const statusWord = R.status === "open" ? "geöffnet" : R.status === "closed" ? "geschlossen" : "ohne aktuelle Meldung";
  const parts = [L.total ? `${num(L.open)} von ${num(L.total)} Liften` : "", kmOk ? `${num(S.open_km, 1)} von ${num(S.total_km)} km Pisten` : "",
    N.mountain_cm != null ? `${num(N.mountain_cm)} cm Schnee am Berg` : "", N.fresh_cm ? `${num(N.fresh_cm)} cm Neuschnee` : ""].filter(Boolean);
  const lead = `Stand ${dateTime(R.fetched_at, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}: ${R.name} ist ${statusWord}${parts.length ? ` – ${parts.join(", ")}` : ""}.`;
  const since = sy && (sy.lifts || sy.slopes)
    ? `<span class="since${sy.lifts < 0 ? " down" : ""}">${sy.lifts >= 0 ? "▲" : "▼"} Seit gestern ${signed(sy.lifts)} Lifte, ${signed(sy.slopes)} Pisten${sy.km ? ` (${signed(sy.km)} km)` : ""}</span>` : "";
  const types = Object.entries(R.lifts_by_type || {}).map(([k, v]) => bar(LIFT_TYPE_PLURAL[k] || LIFT_TYPE[k] || k, pct(v.open, v.total), `${num(v.open)}/${num(v.total)}`)).join("");
  const diffs = Object.entries(R.slopes_by_difficulty || {}).map(([k, v]) => {
    const d = DIFFICULTY[k] || [k, "#777"];
    const label = `<i class="dot" style="background:${d[1]};margin-right:7px;${k === "difficult" ? "box-shadow:0 0 0 1.5px #cbd5e1" : ""}"></i>${esc(d[0])}`;
    return bar(label, pct(v.open_km ?? v.open, v.total_km ?? v.total), `${v.total_km != null ? `${num(v.open_km, 1)}/${num(v.total_km)} km ` : ""}<span>(${num(v.open)}/${num(v.total)})</span>`, true);
  }).join("");
  const sessions = (R.hours?.sessions || []).map((s) => {
    const days = (s.days || []).length === 7 ? "Täglich" : (s.days || []).map((x) => WEEKDAY[x] || x).join(", ");
    return `<dt>${esc(days)}${s.kind && s.kind !== "day" ? ` (${esc(s.kind === "night" ? "Nacht" : s.kind)})` : ""}</dt><dd>${esc(s.from || "–")}–${esc(s.to || "–")}${s.varies ? " · variiert" : ""}</dd>`;
  }).join("");
  const stations = (N.stations || []).map((s) => `<tr><td>${esc(stationName(s.name))}</td><td class="n">${s.elevation_m != null ? `${num(s.elevation_m)} m` : "–"}</td><td class="n">${s.depth_cm != null ? `${num(s.depth_cm)} cm` : "–"}</td><td class="n">${s.fresh_cm != null ? `${num(s.fresh_cm)} cm` : "–"}</td><td class="n">${s.temperature_c != null ? `${num(s.temperature_c, 1)} °C` : "–"}</td></tr>`).join("");
  const av = A && AVALANCHE[A.danger_level];
  const website = safeUrl(R.website);
  const sources = (R.source_details?.conditions || []).map((s) => safeUrl(s.url)).filter(Boolean)
    .map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).host.replace(/^www\./, ""))}</a>`).join(", ");

  return `
    <p class="lead">${esc(lead)}</p>${since}
    <div class="grid">
      ${kpiCard("Lifte", `${num(L.open)}/${num(L.total)}`, pL, `${pL != null ? `${pL} % offen` : "keine Angabe"}${sy?.lifts ? ` · <em>${signed(sy.lifts)} seit gestern</em>` : ""}`)}
      ${kpiCard("Pisten", `${num(S.open)}/${num(S.total)}`, pS, `${kmOk ? `${S.open_km_estimated ? "≈" : ""}${num(S.open_km, 1)}/${num(S.total_km)} km` : "km unbekannt"}${sy?.slopes ? ` · <em>${signed(sy.slopes)} seit gestern</em>` : ""}`)}
    </div>
    <div class="grid c3">
      ${smallCard(`Berg${eTop ? ` · ${num(eTop)} m` : ""}`, N.mountain_cm != null ? `${num(N.mountain_cm)}<small>cm</small>` : "–", esc(SNOW_CONDITION[N.condition_type] || N.condition || "Schneehöhe"))}
      ${smallCard(`Tal${eBot ? ` · ${num(eBot)} m` : ""}`, N.valley_cm != null ? `${num(N.valley_cm)}<small>cm</small>` : "–", "Schneehöhe")}
      ${smallCard("Neuschnee", N.fresh_cm != null ? `+${num(N.fresh_cm)}<small>cm</small>` : "–", N.last_snowfall ? `Letzter Schneefall ${esc(day(N.last_snowfall))}` : "&nbsp;")}
    </div>
    ${A ? `<div class="card"><div class="card-h"><span>Lawinengefahr</span><span>${esc(A.region || "")}</span></div>
      <span class="v-l" style="font-size:22px;margin-top:8px">${av ? `<i class="lvl" style="background:${av[0]};${A.danger_level === 5 ? "color:#fff" : ""}">${esc(A.danger_level)}</i>${esc(av[1])}` : "–"}</span>
      ${A.problems?.length ? `<span class="sub">Lawinenprobleme: ${esc(A.problems.map((p) => AVALANCHE_PROBLEM[p] || p).join(", "))}</span>` : ""}
      <span class="sub">Gültig ${esc(dateTime(A.valid_from))} bis ${esc(dateTime(A.valid_until))} · <a href="https://www.slf.ch/de/lawinenbulletin-und-schneesituation/" target="_blank" rel="noopener">Lawinenbulletin SLF</a></span><span class="sub" style="margin-top:4px">Nur zur Orientierung – verbindlich ist das aktuelle Lawinenbulletin des SLF.</span></div>` : ""}
    ${types ? `<div class="card"><div class="card-h"><span>Lifte nach Typ</span></div><div class="bars">${types}</div></div>` : ""}
    ${diffs ? `<div class="card"><div class="card-h"><span>Pisten nach Schwierigkeit</span></div><div class="bars">${diffs}</div></div>` : ""}
    <div class="grid">
      <div class="card"><div class="card-h"><span>Liftzeiten</span></div>${sessions ? `<dl class="kv">${sessions}</dl><span class="sub">Geplante Betriebszeiten</span>` : '<span class="sub">Keine Angabe</span>'}</div>
      <div class="card"><div class="card-h"><span>Saison</span></div><dl class="kv"><dt>Start</dt><dd>${esc(day(R.season?.opens?.date))}</dd><dt>Ende</dt><dd>${esc(day(R.season?.closes?.date))}</dd></dl><span class="sub">Änderungen vorbehalten</span></div>
    </div>
    ${stations ? `<div class="card"><div class="card-h"><span>Messpunkte</span></div><div class="scroll"><table><thead><tr><th>Messpunkt</th><th class="n">Höhe</th><th class="n">Schnee</th><th class="n">Neu</th><th class="n">Temp.</th></tr></thead><tbody>${stations}</tbody></table></div></div>` : ""}
    ${groupsHtml()}
    <div class="actions">${website ? `<a class="btn primary" href="${esc(website)}" target="_blank" rel="noopener">Website des Skigebiets</a>` : ""}</div>
    <p class="note">Quellen: ${sources || "–"} via LiftRadar (CC BY 4.0). Geprüft ${esc(dateTime(R.fetched_at))}.</p>`;
}

const bar = (label, p, value, labelIsHtml = false) =>
  `<div class="brow"><span>${labelIsHtml ? label : esc(label)}</span><div class="track" role="img" aria-label="${p ?? 0} Prozent offen"><i style="width:${p ?? 0}%"></i></div><b>${value}</b></div>`;
const kpiCard = (title, value, p, sub) =>
  `<div class="card"><div class="card-h"><span>${title}</span></div><span class="v-xl">${esc(value)}</span><div class="track" role="img" aria-label="${p ?? 0} Prozent offen"><i style="width:${p ?? 0}%"></i></div><span class="sub">${sub}</span></div>`;
const smallCard = (title, value, sub) => `<div class="card"><div class="card-h"><span>${esc(title)}</span></div><span class="v-l">${value}</span><span class="sub">${sub}</span></div>`;

function groupsHtml() {
  const r = state.resort, all = cb.resorts(), groups = cb.groups();
  return [...new Set([r.linked_area, r.ski_region].filter(Boolean))].map((id) => groups[id] && { id, ...groups[id] }).filter(Boolean).map((g) => {
    const members = g.members.map((m) => all.find((x) => x.id === m)).filter(Boolean).map((m) => `
      <button class="member" data-goto="${esc(m.id)}" aria-current="${m.id === r.id}">
        <i class="dot" style="background:${STATUS_COLOR[m.status] || STATUS_COLOR.unknown}" aria-hidden="true"></i>
        <span>${esc(m.name)}${m.id === r.id ? " <small>(dieses)</small>" : ""}</span>
        <small>${m.lifts ? `${num(m.lifts.open)}/${num(m.lifts.total)} Lifte` : ""}</small>
        <small>${m.slopes?.open_km != null ? `${num(m.slopes.open_km, 1)}${m.slopes.total_km ? `/${num(m.slopes.total_km)}` : ""} km` : ""}</small>
      </button>`).join("");
    const web = safeUrl(g.website);
    return `<div class="card"><div class="card-h"><span>${g.kind === "linked" ? "Verbundenes Skigebiet" : "Skiregion"}</span></div>
      <h3 style="margin:6px 0 2px">${esc(g.name)}</h3>${members}${web ? `<a class="note" href="${esc(web)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:10px">${esc(new URL(web).host.replace(/^www\./, ""))}</a>` : ""}</div>`;
  }).join("");
}

function weather() {
  const W = state.detail.weather, P = W?.points || [];
  if (!P.length) return '<p class="note">Für dieses Skigebiet ist keine Wetterprognose verfügbar.</p>';
  const labels = ["Tal", "Mitte", "Berg"], i = Math.min(ui.elev, P.length - 1), p = P[i];
  const seg = `<div class="seg" role="group" aria-label="Höhenlage">${P.map((x, k) =>
    `<button data-elev="${k}" aria-pressed="${k === i}">${labels[k] || esc(x.name)}<small>${num(x.elevation_m)} m</small></button>`).join("")}</div>`;
  const now = p.now || {}, fz = p.hours?.[0]?.freezing_level_m, d7 = (p.days || []).slice(0, 7);
  const sum7 = d7.reduce((a, d) => a + (d.snowfall_cm || 0), 0);
  const peak = d7.reduce((m, d) => ((d.snowfall_cm || 0) > (m?.snowfall_cm || 0) ? d : m), null);
  const rows = (p.days || []).map((d) => `
    <div class="dayrow"><b>${esc(weekday(d.date))}</b><span class="w">${esc(WEATHER[d.weather_code] ?? "")}</span>
      <span class="n">${num(d.temperature_min_c)}° / ${num(d.temperature_max_c)}°</span>
      <span class="n${d.snowfall_cm ? " snow" : ""}">${d.snowfall_cm ? `${num(d.snowfall_cm, d.snowfall_cm < 1 ? 1 : 0)} cm` : "–"}</span>
      <span class="n hide-s${d.wind_gusts_max_kmh > 60 ? " gust" : ""}">${num(d.wind_gusts_max_kmh)} km/h</span></div>`).join("");
  return `${seg}
    <div class="grid c3">
      ${smallCard("Jetzt", `${num(now.temperature_c)}°`, esc(WEATHER[now.weather_code] ?? ""))}
      ${smallCard("Wind", `${num(now.wind_kmh)}<small>km/h</small>`, `Nullgradgrenze ${fz != null ? `${num(fz)} m` : "–"}`)}
      ${smallCard("Neuschnee 7 Tage", `${num(sum7)}<small>cm</small>`, peak && peak.snowfall_cm >= 1 ? `Spitze ${esc(weekday(peak.date))}: ${num(peak.snowfall_cm)} cm` : "kaum Schneefall")}
    </div>
    <div class="card"><div class="days" role="table" aria-label="Prognose 14 Tage">
      <div class="dayrow head" role="row"><span>Tag</span><span>Wetter</span><span class="n">Min/Max</span><span class="n">Schnee</span><span class="n hide-s">Böen</span></div>${rows}</div></div>
    <p class="note">Modellprognose von Open-Meteo, aktualisiert ${esc(dateTime(W.fetched_at))}. Böen über 60 km/h sind gelb markiert.</p>`;
}

function lifts() {
  const D = state.detail, onMap = new Set((state.geo?.lifts || []).map((l) => l.item).filter(Boolean));
  const order = { open: 0, preparation: 1, closed: 2, unknown: 3 };
  const counts = (a) => ({ all: a.length, open: a.filter((x) => x.status === "open").length, closed: a.filter((x) => x.status !== "open").length });
  const chips = (a, f, g) => { const c = counts(a); return `<div class="chips" role="group" data-group="${g}">${[["all", "Alle"], ["open", "Offen"], ["closed", "Geschlossen"]].map(([v, l]) => `<button class="chip${f === v ? " on" : ""}" data-filter="${v}" aria-pressed="${f === v}">${l} <span class="n">${c[v]}</span></button>`).join("")}</div>`; };
  const pick = (a, f) => a.filter((x) => f === "all" || (f === "open" ? x.status === "open" : x.status !== "open")).sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3));
  const liftRows = pick(D.lifts || [], ui.liftFilter).map((l) => {
    const has = onMap.has(l.id), len = l.length_m ?? l.map_length_m, lo = l.bottom_m ?? l.map_bottom_m, hi = l.top_m ?? l.map_top_m;
    const meta = [len ? `${num(len)} m` : "", lo && hi ? `${num(lo)}–${num(hi)} m ü. M.` : "", l.capacity_per_hour ? `${num(l.capacity_per_hour)} P./h` : ""].filter(Boolean).join(" · ");
    const tag = has ? "button" : "div";
    return `<${tag} class="item" ${has ? `data-lift="${esc(l.id)}" aria-pressed="${ui.selected === l.id}"` : ""}>
      <span class="ic">${liftIcon(l.type)}<i class="dot" style="background:${STATUS_COLOR[l.status] || STATUS_COLOR.unknown}"></i></span>
      <span class="t">${esc(l.name)}</span><span class="r" style="color:${STATUS_COLOR[l.status] || STATUS_COLOR.unknown}">${esc(STATUS_TEXT[l.status] || "")}</span>
      <span class="m">${esc(LIFT_TYPE[l.type] || "")}${meta ? ` · ${esc(meta)}` : ""}</span></${tag}>`;
  }).join("");
  const slopeRows = pick(D.slopes || [], ui.slopeFilter).map((s) => {
    const col = SLOPE_COLOR[s.colour] || "#777", len = s.length_m ?? s.map_length_m;
    return `<div class="item"><span class="ic" style="color:${col === "#111111" ? "#e5e7eb" : col}">${LIFT_ICON.slope}<i class="dot" style="background:${STATUS_COLOR[s.status] || STATUS_COLOR.unknown}"></i></span>
      <span class="t">${esc(s.name || "Piste")}</span><span class="r" style="color:${STATUS_COLOR[s.status] || STATUS_COLOR.unknown}">${esc(STATUS_TEXT[s.status] || "")}</span>
      <span class="m">${esc((DIFFICULTY[s.difficulty] || [s.difficulty || ""])[0])}${len ? ` · ${num(len)} m` : ""}</span></div>`;
  }).join("");
  return `
    <h3>Lifte</h3>
    ${(D.lifts || []).length ? `${chips(D.lifts, ui.liftFilter, "lift")}${liftRows ? `<div class="items">${liftRows}</div>` : '<p class="note">Keine Lifte in dieser Auswahl.</p>'}${onMap.size ? '<p class="note">Lift antippen, um ihn auf der Karte zu zeigen.</p>' : ""}` : '<p class="note">Keine Einzelangaben zu den Liften.</p>'}
    <h3 style="margin-top:8px">Pisten</h3>
    ${(D.slopes || []).length ? `${chips(D.slopes, ui.slopeFilter, "slope")}${slopeRows ? `<div class="items">${slopeRows}</div>` : '<p class="note">Keine Pisten in dieser Auswahl.</p>'}` : '<p class="note">Keine Einzelangaben zu den Pisten.</p>'}`;
}

function dailyRuns() {
  const u = state.detail.runs;
  if (!u?.time?.length) return [];
  const byDay = {};
  u.time.forEach((t, i) => { byDay[localKey(new Date(t))] = { d: localKey(new Date(t)), lo: u.lifts_open[i], lt: u.lifts_total[i], snow: u.mountain_cm[i] }; });
  return Object.values(byDay).slice(-30);
}
function history() {
  const D = state.detail, u = D.runs;
  if (!u?.time?.length) return '<p class="note">Für dieses Skigebiet ist noch kein Verlauf vorhanden.</p>';
  const log = [];
  for (let i = 1; i < u.time.length; i++) {
    const ch = [];
    if (u.status[i] !== u.status[i - 1]) ch.push(`Status: <b>${esc(STATUS_TEXT[u.status[i]] || u.status[i])}</b>`);
    if (u.lifts_open[i] !== u.lifts_open[i - 1]) ch.push(`Lifte ${num(u.lifts_open[i - 1])} → <b>${num(u.lifts_open[i])}/${num(u.lifts_total[i])}</b>`);
    if (u.slopes_open[i] !== u.slopes_open[i - 1]) ch.push(`Pisten ${num(u.slopes_open[i - 1])} → <b>${num(u.slopes_open[i])}/${num(u.slopes_total[i])}</b>`);
    if (ch.length) log.push({ t: u.time[i], h: ch.join(" · ") });
  }
  const LL = D.liftChanges?.lifts || [], names = Object.fromEntries(LL.map((l) => [l.id, l.name]));
  for (const c of D.liftChanges?.changes || []) {
    const id = typeof c.lift === "number" ? LL[c.lift]?.id : c.lift;
    if (c.time && id != null && c.status) log.push({ t: c.time, h: `${esc(names[id] || id)}: <b>${esc(STATUS_TEXT[c.status] || c.status)}</b>` });
  }
  log.sort((a, b) => Date.parse(b.t) - Date.parse(a.t));
  return `
    <div class="card"><div class="card-h"><span>Letzte 30 Tage</span><span><i class="dot" style="background:var(--bar);margin-right:5px"></i>Lifte offen&nbsp;&nbsp;<i class="dot" style="background:#fff;margin-right:5px"></i>Schnee Berg</span></div>
      <div class="chart" id="chart"><svg role="img" aria-label="Verlauf der offenen Lifte und der Schneehöhe in den letzten 30 Tagen"></svg></div></div>
    <div class="card"><div class="card-h"><span>Änderungen</span></div><div class="log">${log.slice(0, 40).map((x) =>
      `<div><time datetime="${esc(x.t)}">${esc(dateTime(x.t, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}</time><span>${x.h}</span></div>`).join("") || '<p class="note">Keine Änderungen.</p>'}</div></div>`;
}
function drawChart() {
  const box = $("chart");
  if (!box || !state?.detail || box.closest("[hidden]")) return;
  const svg = box.querySelector("svg"), D = dailyRuns();
  if (!D.length) return;
  const W = box.clientWidth || 500, H = box.clientHeight || 210, pl = 30, pr = 50, pt = 10, pb = 22, iw = W - pl - pr, ih = H - pt - pb;
  const maxL = Math.max(1, ...D.map((d) => d.lt || 0)), maxS = Math.max(10, ...D.map((d) => d.snow || 0)), bw = iw / D.length;
  const label = (k) => new Date(D[k].d + "T12:00").toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" });
  const bars = D.map((d, i) => { const h = ((d.lo || 0) / maxL) * ih;
    return `<rect x="${pl + i * bw + 1}" y="${pt + ih - h}" width="${Math.max(1, bw - 2)}" height="${h}" rx="2" fill="#8ec5ff" opacity=".85"><title>${esc(day(d.d))}: ${num(d.lo)}/${num(d.lt)} Lifte, ${d.snow != null ? `${num(d.snow)} cm` : "–"}</title></rect>`; }).join("");
  const pts = D.map((d, i) => (d.snow == null ? null : [pl + i * bw + bw / 2, pt + ih - (d.snow / maxS) * ih])).filter(Boolean);
  svg.innerHTML = `<line x1="${pl}" x2="${W - pr}" y1="${pt + ih}" y2="${pt + ih}" stroke="#233654"/>${bars}
    ${pts.length > 1 ? `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#fff" stroke-width="2"/>` : ""}
    <text x="${pl - 6}" y="${pt + 9}" fill="#8ea2bb" font-size="11" text-anchor="end">${num(maxL)}</text>
    <text x="${pl - 6}" y="${pt + ih}" fill="#8ea2bb" font-size="11" text-anchor="end">0</text>
    <text x="${W - pr + 6}" y="${pt + 9}" fill="#8ea2bb" font-size="11">${num(maxS)} cm</text>
    <text x="${pl}" y="${H - 4}" fill="#8ea2bb" font-size="11">${label(0)}</text>
    <text x="${W - pr}" y="${H - 4}" fill="#8ea2bb" font-size="11" text-anchor="end">${label(D.length - 1)}</text>`;
}

function webcams() {
  const r = state.resort, l = r.location;
  return `<div id="cams"><p class="note">Webcams werden geladen …</p></div>
    ${l ? `<div class="actions"><a class="btn" href="https://www.windy.com/-Webcams/webcams?${l.lat},${l.lon},12" target="_blank" rel="noopener">Alle Webcams auf Windy</a></div>` : ""}`;
}
export function setCams(cams, error) {
  if (!state) return;
  state.cams = { cams, error };
  fillCams();
}
function fillCams() {
  const box = $("cams");
  if (!box || !state?.cams) return;
  const { cams, error } = state.cams;
  if (error) { box.innerHTML = `<p class="note">Webcams nicht verfügbar: ${esc(error)}.</p>`; return; }
  if (!cams.length) { box.innerHTML = '<p class="note">Keine Webcams im Umkreis von 15 km.</p>'; return; }
  box.innerHTML = `<div id="player"></div><div class="cams">${cams.map((w, i) => {
    const img = safeUrl(w.images?.current?.preview || w.images?.current?.thumbnail);
    return `<button class="cam" data-cam="${i}"><img loading="lazy" ${img ? `src="${esc(img)}"` : ""} alt=""><span>${esc(w.title || "Webcam")}</span></button>`;
  }).join("")}</div>
    <p class="note" style="margin-top:10px">Webcams provided by <a href="https://www.windy.com/" target="_blank" rel="noopener">windy.com</a> — <a href="https://www.windy.com/webcams/add" target="_blank" rel="noopener">add a webcam</a></p>`;
  box.querySelectorAll("[data-cam]").forEach((b) => b.addEventListener("click", () => {
    const w = cams[+b.dataset.cam], pick = (v) => (typeof v === "string" ? v : v?.embed || "");
    const src = safeUrl(pick(w.player?.live) || pick(w.player?.day)) || `https://webcams.windy.com/webcams/public/embed/player/${encodeURIComponent(w.webcamId)}/day`;
    const detail = safeUrl(w.urls?.detail) || `https://www.windy.com/webcams/${encodeURIComponent(w.webcamId)}`;
    $("player").innerHTML = `<iframe class="player" src="${esc(src)}" title="${esc(w.title || "Webcam")}" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"></iframe>
      <p class="note" style="margin:6px 0 12px">${esc(w.title || "")} · <a href="${esc(detail)}" target="_blank" rel="noopener">auf Windy ansehen</a></p>`;
    $("player").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }));
}

/* ---------- Klicks im Inhalt ---------- */
function onBodyClick(e) {
  const elev = e.target.closest("[data-elev]");
  if (elev) { ui.elev = +elev.dataset.elev; renderSection("weather"); return; }
  const f = e.target.closest("[data-group] [data-filter]");
  if (f) { const g = f.parentElement.dataset.group; ui[g === "lift" ? "liftFilter" : "slopeFilter"] = f.dataset.filter; renderSection("lifts"); return; }
  const lift = e.target.closest("[data-lift]");
  if (lift) { selectLift(lift.dataset.lift); cb.focusLift(lift.dataset.lift, true); return; }
  const go = e.target.closest("[data-goto]");
  if (go && go.dataset.goto !== state?.resort.id) cb.select(go.dataset.goto);
}

/** Lift markieren (aus Liste oder Karte). */
export function selectLift(item, fromMap = false) {
  ui.selected = item;
  if (fromMap && ui.tab !== "lifts") { ui.liftFilter = "all"; setTab("lifts"); renderSection("lifts"); }
  el.pb.querySelectorAll("[data-lift]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lift === item));
  if (fromMap) el.pb.querySelector(`[data-lift="${CSS.escape(item)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
}

export const currentTab = () => ui.tab;
export const panelWidth = () => (isPhone() ? 0 : el.panel.offsetWidth);
