# Regeln für KI-Helfer (Claude, Gemini/Antigravity und andere)

Dieses Repo wird abwechselnd von mehreren KIs bearbeitet. Diese Datei ist für **alle** verbindlich.
Sprache im Projekt: **Deutsch** (Texte im Spiel, Kommentare, Commit-Nachrichten).

## 0. Rückfragen zuerst (seit 08.12.2026)

- Bevor du Code schreibst oder Dateien änderst: Anfrage analysieren und Timo **2–4 kurze, präzise Rückfragen** zu Spielmechanik, Design, Steuerung oder Balancing stellen. Auf seine Antwort warten, dann umsetzen.
- Ist ein Paket schon in einem freigegebenen Design (`docs/superpowers/specs/`) festgelegt, nur nach dem fragen, was dort offen ist.

## 1. Bevor du anfängst

1. `git checkout main && git pull` – immer zuerst den neuesten Stand holen. Ist noch ein Pull Request der anderen KI offen (`gh pr list`), erst warten, bis er zusammengeführt ist.
2. **`docs/UEBERGABE.md` lesen.** Dort steht, was zuletzt gemacht wurde, was halb fertig ist und was als Nächstes dran ist.
3. Diese Datei und das README lesen. Größere Entwürfe und Pläne liegen in `docs/superpowers/specs/` und `docs/superpowers/plans/`.

## 2. Goldene Regeln

- **Immer nur eine KI zur selben Zeit.** Nie gleichzeitig Gemini und Claude an diesem Repo arbeiten lassen.
- **Kein Umbau der Architektur.** Kein Wechsel auf JavaScript, React, Tailwind, Socket.io oder andere Frameworks. Keine neuen Abhängigkeiten ohne Rückfrage bei Timo.
- **Keine Server, keine Kosten.** Das Spiel läuft komplett im Browser über GitHub Pages; Koop läuft Peer-to-Peer über PeerJS (WebRTC). Höchstens 4 Spieler (Host + 3 Gäste, Stern-Verbindung über den Host) [T 10.12.].
- **Kleine Schritte.** Eine Aufgabe → testen → committen → `docs/UEBERGABE.md` aktualisieren → Pull Request (siehe Abschnitt 5).
- **Tests müssen grün bleiben.** Vor jedem Commit `npm test` und `npm run build`. Wenn möglich auch `npm run test:e2e`.
- **Nichts löschen, was du nicht verstehst.** Bei Unklarheit lieber in `docs/UEBERGABE.md` unter „Offene Fragen“ notieren.
- **Lizenzen:** Nur Modelle, Klänge und Texturen mit CC0, CC BY oder CC BY-NC-SA (nicht ND). Jeden Eintrag in `public/assets/LIZENZEN.md` nachtragen. Nichts aus Call of Duty oder anderen kommerziellen Spielen kopieren.
- **Inhalt:** Figuren sind eindeutig erwachsen, keine Nacktheit. Keine verfassungswidrigen Kennzeichen (§ 86a StGB).
- **Leistung:** Muss auf Intel UHD Graphics (Timos Laptop) flüssig laufen. Ziel ≥ 50–60 FPS auf Niedrig/Mittel.

## 3. Technik und Aufbau

- Three.js + **TypeScript**, Build mit **Vite**. Physik: Rapier (WASM). Wegfindung: recast-navigation. Koop: PeerJS.
- `src/logic/` – reine Spiellogik **ohne** Three.js; jede Änderung hier braucht Vitest-Tests in `tests/`.
- `src/engine/` – Darstellung, Physik, Figuren (`figures.ts`, `figure-animator.ts`), Koop (`coop.ts`, `net.ts`).
- `src/ui/` – HUD, Menüs, Einstellungen, Figurenvorschau.
- `public/assets/` – fertige Modelle (GLB), Klänge, `LIZENZEN.md`.
- `assets-quelle/` – Quelldateien und Werkzeuge (z. B. `figuren/riggen.py` für Blender 5.3).
- Karten aus Blender werden über Objektnamen erkannt (siehe README).

### Figuren (Stand 06.12.2026)

- Geriggt: Nyxpaw, Ofelia (`public/assets/figuren/*-rig.glb`). Brust-/Po-Federphysik über eigene Federn (`src/logic/spring.ts`), **nicht** über die Bibliothek `wiggle`.
- Netzwerk: Figurenwahl wird über das bestehende Protokoll in `src/logic/net-protocol.ts` synchronisiert. Neue Felder (z. B. Outfit, Tattoos) dort ergänzen und testen.

## 4. Befehle

```bash
npm ci             # Abhängigkeiten installieren (einmalig)
npm run dev        # Spiel lokal starten (Link erscheint im Terminal)
npm test           # Logik-Tests
npm run test:e2e   # Browser-Tests (braucht Playwright-Browser)
npm run build      # Prüfen, ob alles baut
```

## 5. Automatischer Ablauf über Pull Requests (Pflicht)

**Nie direkt auf `main` pushen.** Jede Arbeit läuft so:

1. Neuen Zweig anlegen: `claude/<thema>` bzw. `gemini/<thema>` (z. B. `gemini/outfit-schalter`).
2. Arbeiten, testen, committen. `docs/UEBERGABE.md` im selben Zweig aktualisieren: Datum, wer, was erledigt, was halb fertig, nächster Schritt.
3. Zweig pushen und Pull Request nach `main` öffnen (`gh pr create --fill` oder über github.com).
4. Ab dann läuft alles automatisch (`.github/workflows/gemini-review.yml`):
   - Tests + Build laufen.
   - Gemini schreibt ein Code-Review als Kommentar in den Pull Request.
   - Sind die Tests grün, wird der Pull Request automatisch in `main` zusammengeführt und das Spiel neu veröffentlicht.
   - Halb fertige Arbeit als **Entwurf** (Draft-PR) öffnen – Entwürfe werden geprüft, aber nicht zusammengeführt.

## 6. Zu Beginn jeder Sitzung: Reviews abarbeiten

Nach `git pull` die Gemini-Reviews der letzten zusammengeführten Pull Requests lesen
(`gh pr list --state merged --limit 5`, dann `gh pr view <nr> --comments`).
Steht dort „Bewertung: Probleme gefunden“, die berechtigten Punkte zuerst beheben (eigener Pull Request).
Unberechtigte Punkte kurz in `docs/UEBERGABE.md` begründen.

## 7. Laptop-Schonung und Abschluss

- Konsequent auf hohe FPS und wenig Speicher optimieren (Low-Poly, InstancedMesh, Geometrien/Materialien beim Entfernen mit `.dispose()` freigeben).
- Code modular halten (getrennte Dateien für Spieler, Gegner, UI, Level, Audio). Keine riesigen externen Bibliotheken.
- Nach jeder Änderung: prüfen, dass das Projekt fehlerfrei baut und keine Konsolenfehler entstehen. Am Ende in 3 Stichpunkten zusammenfassen, was geändert wurde und wie man es im Spiel testet.
