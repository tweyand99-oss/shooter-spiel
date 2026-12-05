# Siedlung Glutfeld – Zombie-Modus (Arbeitstitel)

Ein kostenloses Browser-Spiel (Three.js): Zombies in einer 50er-Jahre-Vorstadtsiedlung mit glühenden Lava-Rissen.
Alleine oder zu zweit im Koop. Läuft direkt im Browser, ohne Installation.

**Stand:** Stufe 1 („Kern“) – Platzhalter-Grafik, die echten Modelle folgen.

## Spielen

- Chrome, Edge oder Firefox am PC (kein Handy).
- Link öffnen → **Alleine spielen**, **Koop hosten** oder **Koop beitreten**.
- Koop: Einer hostet und bekommt einen **5-stelligen Raumcode**, der andere gibt ihn unter „Koop beitreten“ ein.
  Bei Mobilfunk-Internet kann die Direktverbindung scheitern – dann erscheint nach höchstens 15 Sekunden eine Meldung.

## Ziel

Überlebe so viele Runden wie möglich. Für Treffer, Kills und reparierte Bretter gibt es Punkte.
Damit kaufst du Türen (750) zu den Häusern und Waffen aus der **Waffenkiste** (950).
Zombies reißen die Bretter vor den Fenstern ab – halte **Benutzen** gedrückt, um sie wieder anzunageln.
Nicht in die Lava treten!

## Steuerung (in den Einstellungen frei belegbar)

| Aktion | Tastatur / Maus | Controller |
|---|---|---|
| Laufen | W A S D | linker Stick |
| Umsehen | Maus | rechter Stick |
| Springen | Leertaste | A |
| Ducken / Rutschen (aus dem Sprint) | C | B |
| Sprinten | Shift | L3 (linken Stick drücken) |
| Schießen | linke Maustaste | RT |
| Zielen | rechte Maustaste | LT (mit Zielhilfe) |
| Nachladen | R | X |
| Benutzen / Kaufen / Reparieren | E | LB |
| Waffe wechseln | Q oder Mausrad | Y |
| Nahkampf | V | R3 (rechten Stick drücken) |
| Pause | Esc oder P | Start |

Im Einzelspieler hält die Pause das Spiel an, im Koop läuft es weiter.

## Einstellungen

Grafik (Auto, Niedrig, Mittel, Hoch), Musik und Effekte getrennt, Empfindlichkeit für Maus und Controller,
Zielhilfe, Y-Achse umkehren, FPS-Anzeige, Tastenbelegung. Alles wird im Browser gespeichert.

## Für Entwickler

```bash
npm ci
npm run dev        # Entwicklungsserver
npm test           # Logik-Tests (Vitest)
npm run test:e2e   # Browser-Tests (Playwright)
npm run build      # Bauen nach dist/
```

- `src/logic/` – reine Spiellogik ohne Three.js (getestet)
- `src/engine/` – Darstellung (Three.js), Physik (Rapier), Wegfindung (recast-navigation), Koop (PeerJS)
- `src/ui/` – HUD, Menüs, Einstellungen
- Karten aus Blender (GLB): Objekte werden über ihre Namen erkannt (`spieler_start_*`, `zombie_spawn_<zone>_<nr>`,
  `barrikade_*`, `waffenkiste_*`, `lava_*`, `zone_<id>_<kosten>`, `sperre_*`, `deko_*`).
- Zum Testen des Koop in einem Browser: `?netz=lokal` an die Adresse hängen und zwei Tabs öffnen.
- Lizenzen aller Inhalte: `public/assets/LIZENZEN.md`.

Keine Inhalte aus Call of Duty (keine Namen, Logos, Karten-Layouts, Sounds).
