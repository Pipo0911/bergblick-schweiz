# Bergblick Schweiz

Interaktive Karte der Schweizer Skigebiete mit Live-Wetter und Webcams.

**Live:** https://pipo0911.github.io/bergblick-schweiz/

## Funktionen
- 24 Skigebiete von Zermatt bis Samnaun auf der swisstopo-Landeskarte (umschaltbar auf Luftbild)
- Marker nach Temperatur eingefärbt, Neuschnee von heute als Badge
- Liste mit Suche und Sortierung nach Neuschnee, Temperatur oder Name
- Detailpanel pro Skigebiet: aktuelles Wetter, Wind/Böen, Nullgradgrenze, Schneehöhe, Sonnenstunden, 5-Tage-Prognose
- Live-Webcams im Umkreis von 15 km, mit Player direkt im Panel
- **Anlagenstatus pro Skigebiet:** wie viele Lifte offen sind, Liste aller Anlagen mit Status, und die Liftlinien farbig auf der Karte (grün offen, rot geschlossen, orange in Vorbereitung, grau ohne Status)
- Wetter wird alle 15 Minuten automatisch aktualisiert

## Aufbau
| Teil | Technik |
|---|---|
| Frontend | Eine Datei `index.html` (Leaflet 1.9.4, Vanilla JS), gehostet auf GitHub Pages |
| Karte | swisstopo WMTS (Landeskarte, SWISSIMAGE) |
| Wetter | [Open-Meteo](https://open-meteo.com), ohne Key, Downscaling auf Höhe der Bergstation |
| Webcams | [Windy Webcams API v3](https://api.windy.com/webcams) über Supabase-Proxy |
| Anlagenstatus | [LiftRadar](https://liftradar.eu) (Daten von infosnow), über Supabase-Proxy, 1 h gecacht |
| Liftlinien | OpenStreetMap über Overpass API, 24 h gecacht, Zuordnung zum Status über die Stationsnamen |
| Statistik | [GoatCounter](https://www.goatcounter.com) (ohne Cookies), Auswertung unter bergblick.goatcounter.com |

```
index.html                                  Webseite
supabase/functions/bergblick-webcams/       Proxy für die Windy-API (Supabase Edge Function)
supabase/functions/bergblick-lifts/         Anlagenstatus + Liftlinien (Supabase Edge Function)
```

## Webcam-Proxy
Die Edge Function `bergblick-webcams` läuft im Supabase-Projekt `kanban-notizen-sync`.
Sie hält den Windy-Key geheim, nimmt nur Koordinaten in der Schweiz an (Radius max. 25 km)
und speichert Antworten 5 Minuten zwischen.

**Key einrichten:**
1. Auf https://api.windy.com/keys einen Key für **Webcams API** erstellen (ohne Domain-Restriction, da der Aufruf vom Server kommt)
2. In Supabase unter *Edge Functions → Secrets* als `WINDY_API_KEY` hinterlegen

**Neu deployen** (nach Änderungen an der Funktion):
```bash
supabase functions deploy bergblick-webcams --project-ref rrydcfjetigzesebghrg --no-verify-jwt
```

**Neue Domain:** Läuft die Seite unter einer anderen Adresse, muss diese in `ALLOWED` in
`supabase/functions/bergblick-webcams/index.ts` ergänzt und die Funktion neu deployt werden.

Optional können Besucher über «Eigener Webcam-Key» einen eigenen Windy-Key nutzen; er bleibt nur in ihrem Browser.

## Anlagen-Proxy
`bergblick-lifts` sucht zu den Koordinaten eines Skigebiets das nächste Schweizer Gebiet bei LiftRadar,
holt Status und Anlagenliste (höchstens 1× pro Stunde, wie LiftRadar es verlangt) und die Liftlinien aus
OpenStreetMap. Linien, deren Name sich keiner Anlage zuordnen lässt, erscheinen grau gestrichelt.
Kein Key nötig. Neu deployen:
```bash
supabase functions deploy bergblick-lifts --project-ref rrydcfjetigzesebghrg --no-verify-jwt
```

## Hinweise
- Schneehöhe ist ein Modellwert von Open-Meteo, keine gemessene Pistenmeldung.
- Koordinaten der Skigebiete sind Näherungswerte.
- Der Anlagenstatus wird von LiftRadar mehrmals täglich aktualisiert (etwa 08:20, 09:40, 13:40 Uhr), nicht minütlich.
- Windy-Bild-URLs laufen im Gratis-Tarif nach 10 Minuten ab; die Seite fragt sie bei jedem Öffnen neu ab.

## Datenquellen
Karten © swisstopo · Wetter © Open-Meteo (CC BY 4.0) · Webcams © Windy.com · Anlagenstatus: infosnow via LiftRadar (CC BY 4.0) · Liftlinien © OpenStreetMap-Mitwirkende (ODbL)
