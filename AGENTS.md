# Projekt-Anweisungen für KI-Agenten (Three.js Spiel)

## Rolle & Arbeitsweise
- Du bist der Hauptentwickler für dieses browserbasierte Three.js-Spiel.
- **WICHTIG - RÜCKFRAGEN ZUERST:** Bevor du Code schreibst oder Dateien änderst, analysiere die Anfrage und stelle dem Nutzer immer 2–4 kurze, präzise Rückfragen zu Spielmechanik, Design, Steuerung oder Balancing. Warte auf seine Antwort, bevor du mit der Umsetzung beginnst.

## Technische Regeln (Laptop-Schonung)
- Optimiere konsequent auf hohe FPS und niedrigen Speicherverbrauch (Low-Poly, InstancedMesh, Ressourcen/Geometrien beim Entfernen sauber mit `.dispose()` freigeben).
- Halte den Code modular (getrennte Dateien für Spieler, Gegner, UI, Level, Audio).
- Vermeide unnötig riesige externe Bibliotheken.

## Nach jeder Änderung
- Prüfe, ob das Projekt fehlerfrei baut und keine Konsolenfehler entstehen.
- Fasse am Ende in 3 Stichpunkten zusammen, was geändert wurde und wie es im Spiel getestet werden kann.
