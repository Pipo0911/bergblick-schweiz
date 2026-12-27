# Sicherheit

Schneeblick (www.schneeblick.ch) ist ein privates, nicht kommerzielles Projekt.

## Sicherheitslücke melden

Bitte melde Sicherheitsprobleme **nicht** als öffentliches Issue, sondern vertraulich:

- über GitHub: Reiter **Security** → **Report a vulnerability**, oder
- per E-Mail an ph.seewer98@gmail.com

Ich melde mich so bald wie möglich zurück.

## Aufbau

- Statische Website auf GitHub Pages, keine Benutzerkonten, keine Cookies.
- API-Schlüssel (Windy) liegen ausschliesslich als Secret in Supabase, nie im Repository.
- Die Supabase-Funktionen nehmen nur Anfragen von schneeblick.ch an (CORS) und speichern keine Personendaten.
