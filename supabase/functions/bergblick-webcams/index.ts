// Proxy fuer die Windy Webcams API: Key bleibt als Secret (WINDY_API_KEY) auf dem Server.
// Nur Koordinaten in der Schweiz, Radius max. 25 km, Antworten 5 Min. gecacht
// (Windy-Bild-URLs laufen im Gratis-Tarif nach 10 Min. ab).
const ALLOWED = ["https://pipo0911.github.io", "https://schneeblick.ch", "https://www.schneeblick.ch", "null", "http://localhost", "http://127.0.0.1"];
const cache = new Map<string, { t: number; body: string }>();
const TTL = 5 * 60 * 1000;

function cors(origin: string | null) {
  const ok = origin && ALLOWED.some((a) => origin === a || origin.startsWith(a + ":"));
  return {
    "Access-Control-Allow-Origin": ok ? origin! : "https://pipo0911.github.io",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  const json = (o: unknown, s = 200) =>
    new Response(typeof o === "string" ? o : JSON.stringify(o), {
      status: s,
      headers: { ...h, "Content-Type": "application/json", "Cache-Control": "public, max-age=120" },
    });

  const u = new URL(req.url);
  const lat = Number(u.searchParams.get("lat"));
  const lon = Number(u.searchParams.get("lon"));
  const radius = Math.min(Math.max(Number(u.searchParams.get("radius")) || 15, 1), 25);
  if (!(lat >= 45.7 && lat <= 47.9 && lon >= 5.8 && lon <= 10.6)) {
    return json({ error: "Nur Koordinaten in der Schweiz erlaubt" }, 400);
  }

  const key = Deno.env.get("WINDY_API_KEY");
  if (!key) return json({ error: "WINDY_API_KEY fehlt" }, 503);

  const ck = `${lat.toFixed(3)},${lon.toFixed(3)},${radius}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.t < TTL) return json(hit.body);

  const api = `https://api.windy.com/webcams/api/v3/webcams?nearby=${lat},${lon},${radius}` +
    `&limit=12&lang=de&include=images,player,location,urls`;
  const r = await fetch(api, { headers: { "x-windy-api-key": key } });
  if (!r.ok) return json({ error: "Windy HTTP " + r.status }, 502);
  const d = await r.json();
  // deno-lint-ignore no-explicit-any
  const webcams = (d.webcams || []).map((w: any) => ({
    webcamId: w.webcamId,
    title: w.title,
    images: { current: { preview: w.images?.current?.preview, thumbnail: w.images?.current?.thumbnail } },
    player: w.player,
    location: { city: w.location?.city },
    urls: { detail: w.urls?.detail },
  }));
  const body = JSON.stringify({ webcams });
  cache.set(ck, { t: Date.now(), body });
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return json(body);
});
