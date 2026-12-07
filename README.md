# Bergblick Schweiz

Interaktive Karte der Schweizer Skigebiete mit Live-Wetter und Webcams.

- **Karte:** swisstopo Landeskarte / Luftbild (Leaflet)
- **Wetter:** [Open-Meteo](https://open-meteo.com) – ohne Key, Downscaling auf Höhe der Bergstation, Refresh alle 15 Min.
- **Webcams:** [Windy Webcams API v3](https://api.windy.com/webcams) über einen Supabase-Proxy (`supabase/functions/bergblick-webcams`) – der Key liegt als Secret `WINDY_API_KEY` auf dem Server, nicht im Code

## Webcam-Key einrichten
1. Auf https://api.windy.com/keys einen Key für **Webcams API** erstellen
2. In Supabase unter *Edge Functions → Secrets* als `WINDY_API_KEY` hinterlegen
3. Optional: Besucher können über «Eigener Webcam-Key» ihren eigenen Key nutzen

## Hinweise
- Schneehöhe ist ein Modellwert (Open-Meteo), keine Pistenmeldung.
- Bild-URLs von Windy laufen im Gratis-Tarif nach 10 Minuten ab; die Seite lädt sie bei jedem Öffnen neu.
