# Bergblick Schweiz

Interaktive Karte der Schweizer Skigebiete mit Live-Wetter und Webcams.

- **Karte:** swisstopo Landeskarte / Luftbild (Leaflet)
- **Wetter:** [Open-Meteo](https://open-meteo.com) – ohne Key, Downscaling auf Höhe der Bergstation, Refresh alle 15 Min.
- **Webcams:** [Windy Webcams API v3](https://api.windy.com/webcams) – kostenloser Key nötig, wird nur im Browser (localStorage) gespeichert

## Webcam-Key einrichten
1. Auf https://api.windy.com/keys einloggen und einen Key für **Webcams API** erstellen
2. Seite öffnen → «Webcam-API-Key» → Key einfügen → Speichern

## Hinweise
- Schneehöhe ist ein Modellwert (Open-Meteo), keine Pistenmeldung.
- Bild-URLs von Windy laufen im Gratis-Tarif nach 10 Minuten ab; die Seite lädt sie bei jedem Öffnen neu.
