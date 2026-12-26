# Schneeblick

Alle Schweizer Skigebiete live auf einer Karte: offene Lifte und Pisten, Schnee, Lawinengefahr, Wetter am Berg und Webcams.

**Live:** https://www.schneeblick.ch · direkter Link zu einem Gebiet: `…/#zermatt`

## Funktionen
- **Favoriten:** Skigebiete mit dem Stern merken; Filter «Favoriten», Favoriten stehen oben in der Liste und haben auf der Karte einen gelben Rand (gespeichert im Browser)
- **Übersicht:** alle 89 Schweizer Skigebiete von LiftRadar auf der Karte und in der Liste – Suche (auch nach Orten), Filter offen/geschlossen, Sortierung nach offenen Liften, Neuschnee, Schneehöhe oder Pisten-km, Tageszahlen für die ganze Schweiz
- **Skigebiet – Übersicht:** Status, Prüf- und Meldezeit, Zusammenfassung, «seit gestern», Lifte und Pisten (mit km), Schnee Berg/Tal, Neuschnee, Schneeart, Lawinengefahr mit Region, Problemen und Gültigkeit, Lifte nach Typ, Pisten nach Schwierigkeit, Liftzeiten, Saison, Messpunkte, Verbund/Skiregion, Quellen
- **Wetter:** Prognose für Tal, Mitte und Berg über 14 Tage (Temperatur, Schnee, Böen, Sonne, Nullgradgrenze)
- **Lifte & Pisten:** alle Anlagen mit Status, Typ, Länge, Höhe und Kapazität; Antippen zeigt den Lift auf der Karte
- **Verlauf:** Diagramm der letzten 30 Tage und Änderungsverlauf (auch einzelne Lifte)
- **Webcams:** Live-Webcams im Umkreis von 15 km
- **Karte:** dunkle Reliefkarte mit Höhenlinien; Lifte weiss mit Statuspunkten an den Stationen, Pisten nach Schwierigkeit, geschlossene gestrichelt

## Aufbau
| Teil | Technik |
|---|---|
| Frontend | statische Seite ohne Build (`index.html`, `css/`, ES-Module in `js/`), MapLibre GL 4.7, maplibre-contour, GitHub Pages |
| Grundkarte | OpenFreeMap (Stil «Fiord»), Relief und Höhenlinien aus Terrain Tiles (Mapzen) |
| Skigebietsdaten | [LiftRadar](https://liftradar.eu) (CC BY 4.0; Schweizer Daten von infosnow und SLF, Wetter von Open-Meteo) über den Proxy `bergblick-data` |
| Lifte und Pisten auf der Karte | OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL), monatlich selbst aufbereitet nach `data/geo/` (`scripts/build-ski-geo.mjs`, GitHub Action «Kartendaten aktualisieren») |
| Webcams | Windy Webcams API v3 über den Proxy `bergblick-webcams` |
| Statistik | GoatCounter (ohne Cookies), schneeblick.goatcounter.com |

```
index.html                                 Seitengerüst
css/app.css                                Gestaltung (Desktop: Liste + Karte + Seitenpanel; Handy/iPad hoch: Bottom-Sheets)
js/main.js                                 Start, Routing (#id), Ablauf
js/api.js                                  Zugriff auf die Proxys (Timeout, Zwischenspeicher)
js/map.js                                  Karte, Relief, Lifte, Pisten, Skigebiet-Punkte
js/list.js                                 Suche, Filter, Sortierung, Kennzahlen
js/resort.js                               Detailansicht mit Tabs (Übersicht, Wetter, Lifte, Verlauf, Webcams)
js/sheet.js                                ziehbare Bottom-Sheets fürs Handy
js/favorites.js                            Favoriten (localStorage)
js/util.js                                 Hilfsfunktionen, Formatierung, Beschriftungen
icons/                                     Logo (SVG) und App-Icons (PNG)
fonts/                                     Schriften Archivo und Inter, lokal (SIL OFL)
vendor/                                    MapLibre GL JS und maplibre-contour, lokal (BSD-3)
rechtliches.html                           Impressum, Haftung, Datenschutz, Quellen und Lizenzen
status.html                                Status-Dashboard: prüft live Website, Proxy, Webcams, Kartendaten und GitHub-Automatik
data/geo/                                  Lifte, Pisten, Umrisse je Skigebiet aus OpenStreetMap (ODbL)
scripts/build-ski-geo.mjs                  baut data/geo/ aus OpenStreetMap und ordnet die LiftRadar-IDs zu
.github/workflows/ski-geo.yml              führt das Skript monatlich oder per Knopfdruck aus
scripts/zuordnungen.json                   Korrekturen von Hand (OSM-Id → LiftRadar-Id, "-" = nie zuordnen)
data/geo/fehlende-zuordnungen.md           Bericht: welche Lifte noch fehlen, mit Links zum Nachtragen in OpenStreetMap
scripts/health-check.mjs, .github/workflows/health.yml   tägliche Prüfung von Website, Proxy, Webcams und Kartendaten; bei Fehler Issue + Mail
supabase/functions/bergblick-data/         Proxy für LiftRadar (Liste, Skigebiet, Kartendaten)
supabase/functions/bergblick-webcams/      Proxy für die Windy-API
```

## Proxys (Supabase, Projekt kanban-notizen-sync)
**bergblick-data** – kein Key nötig. LiftRadar bittet, jede Datei höchstens einmal pro Stunde zu lesen; der Proxy speichert darum zwischen (Daten 1 h, Kartenkacheln 24 h).
- `?list=1` – alle Schweizer Skigebiete und Verbünde
- `?id=zermatt` – Bericht, Lifte, Pisten, Wetter, Verlauf
- `?geo=zermatt` – Lifte, Pisten und Umriss für die Karte

**bergblick-webcams** – braucht den Windy-Key als Secret `WINDY_API_KEY` (Key von https://api.windy.com/keys, Produkt «Webcams API», ohne Domain-Restriction).

Neu deployen:
```bash
supabase functions deploy bergblick-data --project-ref rrydcfjetigzesebghrg --no-verify-jwt
supabase functions deploy bergblick-webcams --project-ref rrydcfjetigzesebghrg --no-verify-jwt
```
Läuft die Seite unter einer anderen Adresse, muss sie in `ALLOWED` in beiden Funktionen ergänzt werden.

## Hinweise
- LiftRadar liest die Bergbahn-Daten mehrmals täglich (etwa 08:20, 09:40, 13:40 Uhr), nicht minütlich.
- Liftzeiten sind geplante Betriebszeiten, kein Live-Betrieb.
- Die Wetterwerte sind Modellprognosen.

## Datenquellen
Skigebiete: LiftRadar (liftradar.eu, CC BY 4.0) mit Daten von infosnow, SLF und Open-Meteo · Lifte/Pisten: © OpenStreetMap-Mitwirkende (ODbL) · Grundkarte: OpenFreeMap, © OpenMapTiles, OpenStreetMap · Relief: Terrain Tiles (Mapzen) · Webcams: Windy.com

## Wartung

- **Neue Version ausliefern:** bei Änderungen an `js/` oder `css/` die Versionsnummer `?v=…` in `index.html`, `rechtliches.html` und den `import`-Zeilen in `js/` erhöhen, damit Browser nicht die alte Fassung aus dem Zwischenspeicher nehmen.
- **Fehlende Lifte:** siehe `data/geo/fehlende-zuordnungen.md`. Entweder in OpenStreetMap den Namen nachtragen oder in `scripts/zuordnungen.json` von Hand zuordnen.
- **Status auf einen Blick:** https://www.schneeblick.ch/status.html
- **Störungen:** Die Action «Schneeblick prüfen» läuft täglich. Schlägt sie fehl, eröffnet sie ein Issue und GitHub schickt eine Mail.
