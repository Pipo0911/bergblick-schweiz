// Start und Ablaufsteuerung: Daten laden, Routing über #id, Karte, Liste und Detailansicht verbinden.
import { $, isPhone } from "./util.js?v=20261226-5";
import { api } from "./api.js?v=20261226-5";
import { favorites } from "./favorites.js?v=20261226-5";
import { Sheet } from "./sheet.js?v=20261226-5";
import * as map from "./map.js?v=20261226-5";
import * as list from "./list.js?v=20261226-5";
import * as resort from "./resort.js?v=20261226-5";

const store = { resorts: [], groups: {}, current: null, detail: null, geo: null, prevView: null, token: 0, camsFor: null };

const finderSheet = new Sheet($("finder"), $("finderGrab"), [$("finder").querySelector(".finder-head")], { initial: "half" });
const panelSheet = new Sheet($("panel"), $("panelGrab"), [$("ph"), $("tabs")], { initial: "half" });
window.__sheet = (s) => (store.current ? panelSheet : finderSheet).set(s); // für Tests

function padding() {
  if (isPhone()) return { top: 24, left: 24, right: 24, bottom: (panelSheet.height() || 0) + 16 };
  return { top: 48, bottom: 48, left: 48, right: resort.panelWidth() + 48 };
}

const select = (id) => { if (location.hash.slice(1) !== id) location.hash = id; else route(); };
const goHome = () => { history.pushState("", document.title, location.pathname + location.search); route(); };

map.initMap({
  resortClick: select,
  liftClick: (item) => { resort.selectLift(item, true); map.highlightLift(item); },
});
map.setLegend(false);
list.initList({ select });
resort.initResort({
  close: goHome,
  select,
  focusLift,
  resorts: () => store.resorts,
  groups: () => store.groups,
  needCams: loadCams,
});
favorites.onChange(() => map.setResorts(store.resorts, { currentId: store.current?.id, isFav: favorites.has }));

/* ---------- Daten ---------- */
async function loadList(fresh = false) {
  try {
    const j = await api.list(fresh);
    store.resorts = j.resorts || [];
    store.groups = j.groups || {};
    list.renderKpis(store.resorts);
    list.setResorts(store.resorts);
    map.setResorts(store.resorts, { currentId: store.current?.id, isFav: favorites.has });
    route();
  } catch (e) {
    if (store.resorts.length) return; // alte Daten behalten, nächster Versuch später
    $("results").innerHTML = `<p class="empty">Die Skigebiete konnten nicht geladen werden (${e.message}). Bitte laden Sie die Seite in einigen Minuten neu.</p>`;
  }
}

/* ---------- Routing ---------- */
function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  const r = store.resorts.find((x) => x.id === id);
  if (r) { if (store.current?.id !== r.id) open(r); }
  else if (store.current) close();
}
addEventListener("hashchange", route);
$("home").addEventListener("click", (e) => { e.preventDefault(); goHome(); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && store.current && !e.target.closest("input,select")) goHome(); });

function setFocusMode(on) {
  if (on && !document.body.classList.contains("focus")) store.prevView = map.view();
  document.body.classList.toggle("focus", on);
  setTimeout(map.resize, 320);
}

async function open(r) {
  const token = ++store.token;
  store.current = r; store.detail = null; store.geo = null; store.camsFor = null;
  setFocusMode(true);
  list.setCurrent(r.id);
  map.setResorts(store.resorts, { currentId: r.id, isFav: favorites.has });
  map.clearSki(); map.setLegend(true);
  resort.show(r);
  panelSheet.set("half");
  if (r.location) map.flyTo([r.location.lon, r.location.lat], 11.4, padding());
  setTimeout(() => resort.focusTitle(), 300);
  document.title = `${r.name} – Schneeblick`;
  // Besucherstatistik: Aufruf eines Skigebiets einzeln zählen (GoatCounter, ohne Cookies)
  try { window.goatcounter?.count?.({ path: `/#${r.id}`, title: r.name }); } catch { /* Statistik ist optional */ }

  const toast = $("toast");
  toast.textContent = "Lifte und Pisten werden geladen …"; toast.classList.add("on");
  const [detail, geo] = await Promise.allSettled([api.resort(r.id), api.geo(r.id)]);
  if (token !== store.token) return; // inzwischen anderes Skigebiet gewählt
  toast.classList.remove("on");
  if (detail.status === "rejected") { resort.showError(detail.reason.message, () => { store.current = null; route(); }); return; }
  store.detail = detail.value;
  store.geo = geo.status === "fulfilled" ? geo.value : null;
  resort.setDetail(store.detail, store.geo);
  map.setSki(store.geo, store.detail);
  if (store.geo) {
    const listed = store.geo.lifts.filter((l) => l.lr);
    const pts = (listed.length ? listed : store.geo.lifts).flatMap((l) => l.c);
    map.fitPoints(pts.length ? pts : store.geo.runs.flatMap((x) => x.c), padding());
  }
  if (resort.currentTab() === "webcams") loadCams();
}

function close() {
  store.token++;
  store.current = null; store.detail = null; store.geo = null;
  resort.hide();
  list.setCurrent(null);
  map.clearSki(); map.setLegend(false);
  map.setResorts(store.resorts, { isFav: favorites.has });
  document.title = "Schneeblick – Skigebiete der Schweiz live";
  const back = store.prevView;
  setFocusMode(false);
  if (back) setTimeout(() => map.flyTo(back.center, back.zoom, { top: 0, bottom: isPhone() ? (finderSheet.height() || 0) : 0, left: 0, right: 0 }), 340);
}

function focusLift(item) {
  map.highlightLift(item);
  const pts = (store.geo?.lifts || []).filter((l) => l.item === item).flatMap((l) => l.c);
  if (isPhone() && panelSheet.state === "full") panelSheet.set("half");
  map.fitPoints(pts, padding(), 15);
}

async function loadCams() {
  const r = store.current;
  if (!r?.location || store.camsFor === r.id) return;
  store.camsFor = r.id;
  try {
    const j = await api.webcams(r.location.lat, r.location.lon);
    if (store.current === r) resort.setCams(j.webcams || []);
  } catch (e) {
    if (store.current === r) resort.setCams([], e.status === 503 ? "Der Webcam-Dienst ist im Moment nicht verfügbar" : e.message);
    store.camsFor = null;
  }
}

setInterval(() => { if (!document.hidden && !store.current) loadList(true); }, 30 * 60 * 1000);
loadList();
