// Karte: OpenFreeMap «Fiord», Relief und Höhenlinien (Terrain Tiles), Skigebiete, Lifte und Pisten.
/* global maplibregl, mlcontour */
import { $, esc, bboxOf, STATUS_TEXT } from "./util.js?v=20261226-5";

const EMPTY = { type: "FeatureCollection", features: [] };
const SKI_SOURCES = ["ski-area", "ski-runs", "ski-lifts", "ski-stations"];
const RUN_COLOR = { novice: "#2e9e3f", easy: "#1f6fd1", intermediate: "#d62828", advanced: "#111111", expert: "#111111", freeride: "#ef8a00", extreme: "#ef8a00" };

let map, ready = false, onResortClick = () => {}, onLiftClick = () => {}, pending = [];
const whenReady = (fn) => (ready ? fn() : pending.push(fn));

// Die Kartenbibliothek (~800 KB) wird erst nachgeladen, wenn die Liste steht – so erscheint die Seite schneller.
const loadScript = (src) => new Promise((ok, fail) => {
  const s = document.createElement("script");
  s.src = src; s.async = false; s.onload = ok; s.onerror = () => fail(new Error(`${src} konnte nicht geladen werden`));
  document.head.append(s);
});
let loading = null;
function loadLibs() {
  loading ||= Promise.all([loadScript("vendor/maplibre-gl.js"), loadScript("vendor/maplibre-contour.min.js")]);
  return loading;
}

export async function initMap({ resortClick, liftClick }) {
  onResortClick = resortClick; onLiftClick = liftClick;
  try { await loadLibs(); } catch (e) {
    document.getElementById("map").innerHTML = `<p class="empty" style="padding:24px">Die Karte konnte nicht geladen werden. Die Liste funktioniert trotzdem.</p>`;
    return null;
  }
  map = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/fiord",
    center: [8.23, 46.8], zoom: 7, minZoom: 6.2, maxZoom: 16.5,
    maxBounds: [[4.4, 45.0], [12.0, 48.6]],
    attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false,
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({
    compact: true,
    customAttribution: [
      '<a href="https://liftradar.eu" target="_blank" rel="noopener">LiftRadar</a> (CC BY 4.0)',
      'Lifte/Pisten: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap-Mitwirkende</a> (ODbL)',
      'Karte: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a>',
      'Relief: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain Tiles</a> (USGS, NOAA u. a.)',
    ],
  }), "bottom-right");
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.on("load", setup);
  return map;
}

function firstSymbolId() { return (map.getStyle().layers.find((l) => l.type === "symbol") || {}).id; }

function setup() {
  // kompakte Quellenangabe auch beim Start eingeklappt lassen
  document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
  addRelief();
  for (const s of SKI_SOURCES) map.addSource(s, { type: "geojson", data: EMPTY });
  map.addSource("resorts", { type: "geojson", data: EMPTY });
  const look = ["get", "look"];
  const runW = ["match", look, "open", 3.4, "closed", 1.8, 2];
  map.addLayer({ id: "area-fill", type: "fill", source: "ski-area", paint: { "fill-color": "#86efac", "fill-opacity": 0.05 } });
  map.addLayer({ id: "area-line", type: "line", source: "ski-area", paint: { "line-color": "#c79a6b", "line-width": 1.4, "line-dasharray": [3, 2] } });
  map.addLayer({ id: "runs-casing", type: "line", source: "ski-runs", filter: ["==", look, "open"], layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ["case", ["get", "black"], "rgba(255,255,255,.55)", "#0b1220"], "line-width": ["+", runW, 3], "line-opacity": 0.9 } });
  map.addLayer({ id: "runs", type: "line", source: "ski-runs", filter: ["!", ["get", "dashed"]], layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ["get", "color"], "line-width": runW, "line-opacity": ["match", look, "open", 0.95, "closed", 0.75, 0.55] } });
  map.addLayer({ id: "runs-dashed", type: "line", source: "ski-runs", filter: ["get", "dashed"], layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ["get", "color"], "line-width": runW, "line-opacity": ["match", look, "open", 0.95, "closed", 0.7, 0.55], "line-dasharray": [2, 2] } });
  map.addLayer({ id: "lifts-casing", type: "line", source: "ski-lifts", filter: ["==", look, "open"], layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#0b1220", "line-width": 6.5 } });
  map.addLayer({ id: "lifts", type: "line", source: "ski-lifts", filter: ["!=", look, "closed"], layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ["case", ["get", "listed"], "#eeeeee", "#9aa1ab"], "line-width": ["match", look, "open", 3.4, 2], "line-opacity": ["case", ["get", "listed"], 1, 0.6] } });
  map.addLayer({ id: "lifts-closed", type: "line", source: "ski-lifts", filter: ["==", look, "closed"],
    paint: { "line-color": "#eeeeee", "line-width": 1.8, "line-opacity": 0.8, "line-dasharray": [1.5, 2] } });
  map.addLayer({ id: "lifts-hit", type: "line", source: "ski-lifts", paint: { "line-color": "#000", "line-width": 18, "line-opacity": 0 } });
  map.addLayer({ id: "lift-selected", type: "line", source: "ski-lifts", filter: ["==", ["get", "item"], "__none__"], layout: { "line-cap": "round" },
    paint: { "line-color": "#ffd166", "line-width": 6 } });
  map.addLayer({ id: "stations", type: "circle", source: "ski-stations",
    paint: { "circle-radius": ["match", look, "open", 5, "closed", 4, 2.8], "circle-color": ["match", look, "open", "#86efac", "closed", "#7f1d1d", "#9aa1ab"],
      "circle-stroke-color": ["match", look, "closed", "#fca5a5", "#0b1220"], "circle-stroke-width": 1.6 } });
  map.addLayer({ id: "lift-labels", type: "symbol", source: "ski-lifts", minzoom: 12.5, filter: ["get", "listed"],
    layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-size": 11, "text-font": ["Noto Sans Regular"] },
    paint: { "text-color": "#eeeeee", "text-halo-color": "#000", "text-halo-width": 1.2 } });
  map.addLayer({ id: "resorts", type: "circle", source: "resorts",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, ["+", 4, ["*", ["get", "size"], 0.12]], 10, ["+", 7, ["*", ["get", "size"], 0.2]]],
      "circle-color": ["match", ["get", "status"], "open", "#86efac", "closed", "#fca5a5", "#cbd5e1"],
      "circle-opacity": ["case", ["get", "dim"], 0.22, 0.92],
      "circle-stroke-color": ["case", ["get", "fav"], "#fcd34d", "#0b1220"], "circle-stroke-width": ["case", ["get", "fav"], 3, 1.5],
    } });
  map.addLayer({ id: "resort-labels", type: "symbol", source: "resorts", minzoom: 7.6,
    layout: { "text-field": ["get", "name"], "text-size": 12, "text-offset": [0, 1.2], "text-anchor": "top", "text-font": ["Noto Sans Regular"], "text-optional": true },
    paint: { "text-color": "#e9eff7", "text-halo-color": "#0b1220", "text-halo-width": 1.4, "text-opacity": ["case", ["get", "dim"], 0.3, 1] } });

  for (const l of ["resorts", "resort-labels"]) {
    map.on("click", l, (e) => { const id = e.features[0]?.properties?.id; if (id) onResortClick(id); });
    map.on("mouseenter", l, () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; });
  }
  const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
  map.on("click", "lifts-hit", (e) => { const it = e.features[0]?.properties?.item; if (it && it !== "null") onLiftClick(it); });
  map.on("mousemove", "lifts-hit", (e) => {
    const p = e.features[0].properties;
    pop.setLngLat(e.lngLat).setHTML(`<b>${esc(p.name || "Anlage")}</b><br>${esc(p.listed ? STATUS_TEXT[p.look] || "ohne Status" : "nicht im Bericht")}`).addTo(map);
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", "lifts-hit", () => { pop.remove(); map.getCanvas().style.cursor = ""; });

  ready = true;
  pending.splice(0).forEach((fn) => fn());
}

function addRelief() {
  try {
    const dem = new mlcontour.DemSource({ url: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", encoding: "terrarium", maxzoom: 13, worker: true });
    dem.setupMaplibre(maplibregl);
    const before = firstSymbolId();
    map.addSource("dem", { type: "raster-dem", tiles: [dem.sharedDemProtocolUrl], encoding: "terrarium", tileSize: 256, maxzoom: 13 });
    map.addLayer({ id: "hillshade", type: "hillshade", source: "dem",
      paint: { "hillshade-exaggeration": 0.45, "hillshade-shadow-color": "#08111e", "hillshade-highlight-color": "#3a5578", "hillshade-accent-color": "#10223a" } }, before);
    map.addSource("contours", { type: "vector", maxzoom: 15,
      tiles: [dem.contourProtocolUrl({ thresholds: { 11: [200, 1000], 12: [100, 500], 13: [50, 200], 14: [20, 100] }, elevationKey: "ele", levelKey: "level", contourLayer: "contours" })] });
    map.addLayer({ id: "contours", type: "line", source: "contours", "source-layer": "contours", minzoom: 11,
      paint: { "line-color": "rgba(200,215,235,.2)", "line-width": ["match", ["get", "level"], 1, 1, 0.5] } }, before);
    map.addLayer({ id: "contour-labels", type: "symbol", source: "contours", "source-layer": "contours", minzoom: 12.5, filter: [">", ["get", "level"], 0],
      layout: { "symbol-placement": "line", "text-size": 10, "text-field": ["concat", ["number-format", ["get", "ele"], {}], " m"], "text-font": ["Noto Sans Regular"] },
      paint: { "text-color": "rgba(210,222,240,.5)", "text-halo-color": "#0b1626", "text-halo-width": 1 } });
  } catch (e) { console.warn("Relief nicht verfügbar", e); }
}

/** Übersicht aller Skigebiete. */
export function setResorts(list, { currentId = null, isFav = () => false } = {}) {
  whenReady(() => map.getSource("resorts").setData({
    type: "FeatureCollection",
    features: list.filter((r) => r.location).map((r) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [r.location.lon, r.location.lat] },
      properties: { id: r.id, name: r.name, status: r.status, size: r.lifts?.total || 5, dim: !!currentId && currentId !== r.id, fav: isFav(r.id) },
    })),
  }));
}

const look = (s) => (s === "open" ? "open" : s === "closed" || s === "preparation" ? "closed" : "unknown");

/** Lifte, Pisten und Umriss eines Skigebiets mit Status aus dem Bericht. */
export function setSki(geo, detail) {
  whenReady(() => {
    if (!geo) return clearSki();
    const liftStatus = Object.fromEntries((detail?.lifts || []).map((l) => [l.id, l.status]));
    const slopeStatus = Object.fromEntries((detail?.slopes || []).map((s) => [s.id, s.status]));
    const runs = geo.runs.map((r) => {
      const st = r.item ? look(slopeStatus[r.item]) : "unknown", off = r.d === "freeride" || r.d === "extreme";
      return { type: "Feature", geometry: { type: "LineString", coordinates: r.c },
        properties: { look: st, color: r.lr ? RUN_COLOR[r.d] || "#777777" : "#9aa1ab", black: r.d === "advanced" || r.d === "expert", dashed: off || st === "closed" || r.tunnel } };
    });
    const lifts = [], stations = [];
    for (const l of geo.lifts) {
      const p = { look: l.item && liftStatus[l.item] ? look(liftStatus[l.item]) : "unknown", item: l.item || "null", name: l.name || "", listed: !!l.lr };
      lifts.push({ type: "Feature", geometry: { type: "LineString", coordinates: l.c }, properties: p });
      stations.push({ type: "Feature", geometry: { type: "Point", coordinates: l.c[0] }, properties: p },
        { type: "Feature", geometry: { type: "Point", coordinates: l.c[l.c.length - 1] }, properties: p });
    }
    const areas = geo.areas.map((a) => ({ type: "Feature", properties: {},
      geometry: { type: Array.isArray(a.outline?.[0]?.[0]?.[0]) ? "MultiPolygon" : "Polygon", coordinates: a.outline } }));
    map.getSource("ski-area").setData({ type: "FeatureCollection", features: areas });
    map.getSource("ski-runs").setData({ type: "FeatureCollection", features: runs });
    map.getSource("ski-lifts").setData({ type: "FeatureCollection", features: lifts });
    map.getSource("ski-stations").setData({ type: "FeatureCollection", features: stations });
  });
}

export function clearSki() {
  whenReady(() => {
    for (const s of SKI_SOURCES) map.getSource(s).setData(EMPTY);
    map.setFilter("lift-selected", ["==", ["get", "item"], "__none__"]);
  });
}

export function highlightLift(item) {
  whenReady(() => map.setFilter("lift-selected", ["==", ["get", "item"], item || "__none__"]));
}

export function fitPoints(points, padding, maxZoom = 14) {
  if (!points.length) return;
  const b = bboxOf(points);
  whenReady(() => map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding, maxZoom, duration: motion() }));
}

const motion = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 800);
export function flyTo(center, zoom, padding) { whenReady(() => map.flyTo({ center, zoom, padding, duration: motion() })); }
export const view = () => (map ? { center: map.getCenter(), zoom: map.getZoom() } : null);
export const resize = () => map && map.resize();

export function setLegend(detail) {
  $("legend").innerHTML = detail
    ? '<span><b style="background:#86efac"></b>Lift offen</span><span><b style="background:#7f1d1d;border-color:#fca5a5"></b>geschlossen</span><span class="sep"></span><span><i style="background:#1f6fd1"></i>leicht</span><span><i style="background:#d62828"></i>mittel</span><span><i style="background:#111;outline:1px solid #cbd5e1"></i>schwer</span><span><i style="background:repeating-linear-gradient(90deg,#ef8a00 0 4px,transparent 4px 7px)"></i>Skiroute</span>'
    : '<span><b style="background:#86efac"></b>offen</span><span><b style="background:#fca5a5"></b>geschlossen</span><span><b style="background:#cbd5e1"></b>ohne Meldung</span><span><b style="background:transparent;border-color:#fcd34d"></b>Favorit</span>';
}
