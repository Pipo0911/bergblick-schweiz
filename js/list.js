// Liste aller Skigebiete: Suche, Filter, Sortierung, Favoriten.
import { $, esc, num, debounce, ICON, STATUS_COLOR, STATUS_TEXT } from "./util.js?v=20261226-3";
import { favorites } from "./favorites.js?v=20261226-3";

const FILTERS = [["all", "Alle"], ["open", "Offen"], ["closed", "Geschlossen"], ["fav", "Favoriten"]];
const SORT = {
  lifts: (r) => -(r.lifts?.open || 0),
  fresh: (r) => -(r.snow?.fresh_cm || 0),
  snow: (r) => -(r.snow?.mountain_cm || 0),
  km: (r) => -(r.slopes?.open_km || 0),
  name: () => 0,
};
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

let resorts = [], filter = "all", currentId = null, onSelect = () => {};

export function initList({ select }) {
  onSelect = select;
  $("q").addEventListener("input", debounce(render, 120));
  $("sort").addEventListener("change", render);
  $("filters").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    filter = b.dataset.f;
    render();
  });
  $("results").addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) onSelect(b.dataset.id); });
  favorites.onChange(render);
}

export function setResorts(list) { resorts = list; render(); }
export function setCurrent(id) { currentId = id; render(); }

function renderFilters() {
  const counts = {
    all: resorts.length,
    open: resorts.filter((r) => r.status === "open").length,
    closed: resorts.filter((r) => r.status !== "open").length,
    fav: resorts.filter((r) => favorites.has(r.id)).length,
  };
  $("filters").innerHTML = FILTERS.map(([k, l]) =>
    `<button class="chip${filter === k ? " on" : ""}" data-f="${k}" aria-pressed="${filter === k}">${k === "fav" ? ICON.star : ""}${l} <span class="n">${counts[k]}</span></button>`).join("");
}

export function render() {
  renderFilters();
  const q = norm($("q").value.trim());
  const key = SORT[$("sort").value] || SORT.lifts;
  const shown = resorts
    .filter((r) => filter === "all" || (filter === "open" && r.status === "open") || (filter === "closed" && r.status !== "open") || (filter === "fav" && favorites.has(r.id)))
    .filter((r) => !q || norm([r.name, r.region, ...(r.aliases || [])].join(" ")).includes(q))
    .sort((a, b) => (favorites.has(b.id) - favorites.has(a.id)) || key(a) - key(b) || a.name.localeCompare(b.name, "de"));
  $("count").textContent = `${shown.length} ${shown.length === 1 ? "Skigebiet" : "Skigebiete"}`;
  if (!shown.length) {
    $("results").innerHTML = `<p class="empty">${filter === "fav" && !favorites.size
      ? "Noch keine Favoriten. Öffnen Sie ein Skigebiet und tippen Sie auf den Stern."
      : "Kein Skigebiet gefunden. Passen Sie Suche oder Filter an."}</p>`;
    return;
  }
  $("results").innerHTML = shown.map((r) => `
    <button class="res" data-id="${esc(r.id)}" aria-current="${currentId === r.id}">
      <i class="dot" style="background:${STATUS_COLOR[r.status] || STATUS_COLOR.unknown}" aria-hidden="true"></i>
      <span class="res-name">${favorites.has(r.id) ? `<span class="fav" title="Favorit">${ICON.star}</span>` : ""}${esc(r.name)}<span class="sr">, ${esc(STATUS_TEXT[r.status] || "")}</span></span>
      <span class="res-val">${r.lifts ? `${num(r.lifts.open)}/${num(r.lifts.total)}` : "–"} <small>Lifte</small></span>
      <span class="res-sub">${esc(r.region || "")}${r.slopes?.open_km != null ? ` · ${num(r.slopes.open_km, 1)} km Pisten` : ""}</span>
      <span class="res-snow">${r.snow?.mountain_cm != null ? `${num(r.snow.mountain_cm)} cm` : ""}${r.snow?.fresh_cm ? ` <em>+${num(r.snow.fresh_cm)}</em>` : ""}</span>
    </button>`).join("");
}

/** Kennzahlen für die ganze Schweiz (Kopfzeile Desktop, Blatt auf dem Handy). */
export function renderKpis(list) {
  const open = list.filter((r) => r.status === "open").length;
  const lo = list.reduce((a, r) => a + (r.lifts?.open || 0), 0), lt = list.reduce((a, r) => a + (r.lifts?.total || 0), 0);
  const km = list.reduce((a, r) => a + (r.slopes?.open_km || 0), 0);
  const fresh = Math.max(0, ...list.map((r) => r.snow?.fresh_cm || 0));
  const items = [[`${open}/${list.length}`, "Skigebiete offen"], [`${num(lo)}/${num(lt)}`, "Lifte offen"], [num(km), "km Pisten offen"], [fresh ? `+${fresh} cm` : "0 cm", "Neuschnee max."]];
  $("kpis").innerHTML = items.map(([v, l]) => `<div class="kpi"><b>${esc(v)}</b>${esc(l)}</div>`).join("");
  $("kpisM").innerHTML = items.slice(0, 3).map(([v, l]) => `<span><b>${esc(v)}</b>${esc(l)}</span>`).join("");
}
