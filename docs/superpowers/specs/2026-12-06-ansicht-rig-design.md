# Design: Umschaltbare Ansicht + Rig/Animation der Figuren (06.12.2026)

Kurzes Design, von Timo am 06.12.2026 freigegeben („Leg los“).

## Warum
Timo will seine gewählte Frau beim Spielen selbst sehen – mit echten Bewegungen statt starr gleitender Figur, inkl. Brust-/Po-Physik.

## Ziele
1. **Ansicht umschaltbar** Ego ↔ Schulterkamera: Taste **T**, Controller **Back/Select (Knopf 8)**, frei belegbar, Wahl gespeichert.
   - Kamera hinten rechts über der Schulter; rückt an Wänden näher (Strahltest gegen Weltgeometrie).
   - Schießen/Treffer weiter über das Fadenkreuz (Kamerastrahl) – Trefferlogik unverändert.
   - In Schulteransicht: Ego-Waffenmodell aus, Waffe in der rechten Hand der Figur.
2. **Rig + Animation** für Nyxpaw (T-Pose) und Ofelia (A-Pose); Skimaske versuchen, bei starker Verzerrung zurückstellen.
   - Skelett je Figur per Hand-Landmarken gesetzt; Gewichte automatisch (Blender als Python-Modul im Arbeitsordner, „Automatic Weights“).
   - 4 Zusatzknochen (Brust L/R, Po L/R) mit Feder-Physik im Spiel.
   - Animationen: Stehen, Gehen, Rennen, Ducken, Springen, Zielen/Schießen. Quelle: CC0-Animationspaket, auf die Figuren übertragen; falls nichts Passendes → im Code erzeugt.
   - Mitspieler im Koop ebenfalls animiert.
   - Danach Nahaufnahme-Prüfung (Schärfe, Verformung).

## Nicht-Ziele (jetzt)
Hockende/kniende Figuren aufrichten, Nike-Logos Girl 3, Fehlerliste Gesamttest (testet Timo später), echte Waffen-/Zombie-Modelle.

## Anti-Ziele
Unscharfe Figuren; sichtbar zerrissene Achseln/Hüften; FPS unter 50 auf „Auto“ durch die Figur.

## Ansätze (Riggen)
- A) Mixamo – beste Qualität, aber Timo muss selbst hochladen (Anmeldung, kein Datei-Upload aus dem Arbeitsordner möglich). Zurückgestellt als Ausweichweg.
- **B) Automatisch hier – gewählt** (null Aufwand für Timo).

## Dem Bauenden überlassen
Kameraabstände, Federwerte, Wahl des Animationspakets (Lizenz CC0/CC BY prüfen und in LIZENZEN.md eintragen), Übertragungsmethode der Animationen.
