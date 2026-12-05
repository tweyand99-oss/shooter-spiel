# Waffen-Ausbau (22 Waffen inkl. 4 Wunderwaffen) – Bauplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Statt 4 Waffen gibt es 18 normale Waffen und 4 Wunderwaffen in der Waffenkiste, mit eigenen Feuerarten (Durchschlag, Explosion, Kettenblitz, Kegel mit Frost/Brand, Schwerkraft-Wirbel), eigener Ego-Ansicht und eigenem Klang.

**Architektur:** Der Katalog lebt rein in `src/logic/weapons.ts` (Werte, Namen, Klasse, Feuerart). `Game.shoot` verzweigt nach Feuerart. Zombie-Zustände Verlangsamung und Brennen in `ZombieSystem`. Wirbel und Effekte in `src/engine/weapon-effects.ts`. Koop: Host rechnet alles; Effekte gehen als Ereignis `effekt` an den Gast.

**Tech-Stack:** wie Stufe 2a, keine neuen Abhängigkeiten.

**Spec:** `shooter-spiel/design-ergaenzungen.md` (Abschnitt Waffen) und `shooter-spiel/design.md` (Waffenkiste). Timo: „mindestens 20 Waffen mit Wunderwaffen“, „arbeite weiter … ich teste alles auf einmal“ (05.12.2026) – Werte und Namen sind [C]-Vorschläge, beim Test justierbar.

## Global Constraints

- Keine echten Hersteller- oder Waffennamen; deutsche Fantasienamen.
- Höchstens 2 getragene Waffen, davon höchstens 1 Wunderwaffe (eine zweite aus der Kiste ersetzt nicht die erste, sondern wird durch eine normale ersetzt angeboten → Kiste würfelt keine zweite Wunderwaffe).
- Wunderwaffen nur aus der Kiste, Gewicht 4 % (Stufe 4).
- Leistung: keine echten Lichter für Effekte; Effekte ≤ 1 s, Wirbel ≤ 3 s, höchstens 2 Wirbel gleichzeitig.
- Vorhandene Tests bleiben grün (106 Logik, 69 Browser).
- Boss: Wunderwaffen töten ihn nie sofort; Wirbel macht ihm nur Schaden (8 % Max-LP).

## Review Focus

1. Explosion/Wirbel/Kegel nahe am eigenen Spieler: kein Eigenschaden (Spieler nehmen von Waffen nie Schaden).
2. Kettenblitz springt nicht zweimal auf denselben Zombie und nicht durch Wände (Sichtlinie vom vorigen Ziel).
3. Koop: Gast feuert eine Wunderwaffe → Host rechnet Wirkung, Gast sieht den Effekt.
4. Verlangsamung/Brennen auf einem Zombie, der stirbt: kein weiterer Schaden, keine Punkte doppelt.
5. Waffen-IDs im Netz: alle 22 passen in u8, Gast mit beliebiger Waffe wird richtig übertragen.

---

### Task 1: Waffen-Katalog und Kiste

**Dateien:** `src/logic/weapons.ts`, `src/logic/mystery-box.ts`, `src/logic/net-protocol.ts`, Tests `tests/logic/weapons.test.ts`, `tests/logic/mystery-box.test.ts`, `tests/logic/net-protocol.test.ts`

**Schnittstellen (Produces):**
- `WEAPON_IDS: readonly WeaponId[]` (Reihenfolge = Netz-Index), `WeaponId` = Union der 22 IDs.
- `WeaponStats` + `class: WeaponClass`, `mode: FireMode`, `automatic: boolean`, `pierce?: number`, `splash?: number`, `chain?: number`, `cone?: { range: number; deg: number }`, `effect?: 'frost' | 'brand'`, `tier: 1|2|3|4`.
- `isWonder(id): boolean`.
- `MysteryBox.roll` würfelt keine Wunderwaffe, wenn `current` schon eine enthält.

Werte [C]:

| id | Name | Klasse | Modus | Schaden | Kugeln | rpm | Mag | Res. | Nachl. | Streu | Stufe | Extra |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| pistole | Wachhund P8 | pistole | treffer | 40 | 1 | 300 | 8 | 64 | 1.4 | 1 | 1 | |
| revolver | Bulle .44 | pistole | treffer | 110 | 1 | 120 | 6 | 36 | 2.6 | 0.8 | 1 | pierce 1 |
| hornisse | Hornisse | pistole | treffer | 28 | 1 | 900 | 20 | 120 | 1.6 | 3.5 | 1 | auto |
| smg | Wespe | mp | treffer | 30 | 1 | 750 | 30 | 180 | 2.0 | 3 | 2 | auto |
| brummer | Brummer | mp | treffer | 42 | 1 | 600 | 25 | 175 | 2.2 | 3 | 2 | auto |
| funke | Funke | mp | treffer | 24 | 1 | 1100 | 40 | 240 | 2.1 | 4 | 2 | auto |
| sturmgewehr | Ackermann | gewehr | treffer | 45 | 1 | 600 | 30 | 150 | 2.4 | 2 | 2 | auto |
| hammerschlag | Hammerschlag | gewehr | treffer | 75 | 1 | 330 | 20 | 120 | 2.6 | 1.2 | 2 | pierce 1 |
| feldkarabiner | Feldkarabiner | gewehr | treffer | 90 | 1 | 200 | 10 | 80 | 2.2 | 0.6 | 1 | pierce 1 |
| schrotflinte | Pumpe | schrot | treffer | 25 | 8 | 70 | 6 | 36 | 3.0 | 8 | 3 | |
| zwilling | Zwilling | schrot | treffer | 32 | 10 | 300 | 2 | 32 | 2.4 | 10 | 2 | |
| maehdrescher | Mähdrescher | schrot | treffer | 20 | 7 | 300 | 12 | 60 | 3.2 | 9 | 3 | auto |
| kettensaege | Kettensäge | lmg | treffer | 50 | 1 | 700 | 100 | 300 | 5.0 | 3.5 | 3 | auto, pierce 1 |
| sturmglocke | Sturmglocke | lmg | treffer | 70 | 1 | 450 | 60 | 240 | 4.5 | 3 | 3 | auto, pierce 2 |
| langer_atem | Langer Atem | scharf | treffer | 400 | 1 | 45 | 5 | 30 | 3.4 | 0.2 | 3 | pierce 4 |
| habicht | Habicht | scharf | treffer | 160 | 1 | 180 | 10 | 60 | 2.8 | 0.4 | 3 | pierce 2 |
| bolzer | Bolzer | spezial | treffer | 300 | 1 | 60 | 1 | 20 | 1.6 | 0.3 | 2 | pierce 3 |
| kanonenrohr | Kanonenrohr | spezial | explosiv | 600 | 1 | 50 | 1 | 12 | 3.0 | 0.5 | 3 | splash 4 |
| blitzspule | Blitzspule | wunder | kette | 900 | 1 | 120 | 12 | 60 | 2.8 | 0 | 4 | chain 5 (8 m) |
| frostrahler | Frost-Strahler | wunder | kegel | 60 | 1 | 600 | 100 | 300 | 3.0 | 0 | 4 | auto, cone 9 m/14°, frost |
| schwerkraft | Schwerkraft-Kanone | wunder | wirbel | 0 | 1 | 40 | 3 | 15 | 3.2 | 0 | 4 | Wirbel 4 m, 3 s |
| lavawerfer | Lava-Werfer | wunder | kegel | 40 | 1 | 900 | 120 | 360 | 3.5 | 0 | 4 | auto, cone 7 m/22°, brand |

Kisten-Gewichte [C]: Stufe 1 0.40, 2 0.36, 3 0.20, 4 0.04.

- [ ] Tests (RED): 22 IDs, ≥ 18 normale + 4 Wunder; jede ID hat Namen ohne echte Marken; `isWonder`; Kiste: mit Wunderwaffe in `current` nie eine zweite (10.000 Würfe); ohne: Wunderanteil 2–6 %; Netz: Spieler mit `lavawerfer` und `blitzspule` übersteht encode/decode.
- [ ] Umsetzen, GREEN, Commit `feat: Waffen-Katalog mit 22 Waffen`

### Task 2: Feuerarten im Spiel

**Dateien:** `src/engine/game.ts`, `src/engine/zombies.ts`, neu `src/engine/weapon-effects.ts`, Test `tests/e2e/weapons.spec.ts`

**Schnittstellen:** `ZombieSystem.slow(z, factor, sec)`, `ZombieSystem.burn(z, dps, sec, byPlayer)`; `Zombie.slowLeft/slowFactor/burnLeft/burnDps/burnBy`; `Game.vortices`; GameEvent `effekt` `{ type: 'blitz' | 'explosion' | 'strahl' | 'wirbel', points: number[] (x,y,z…), player }`.

- treffer + pierce: ein Strahl trifft bis zu `1 + pierce` verschiedene Zombies; Wand stoppt.
- explosiv: Aufschlagpunkt (Zombie oder Wand, max 120 m); alle Zombies im Radius `splash` bekommen `damage · (1 − d/splash · 0.6)`, Kopfzone nie.
- kette: erstes Ziel per Strahl; dann bis `chain` weitere, jeweils nächster lebender, noch nicht getroffener Zombie ≤ 8 m mit Sichtlinie (Welt-Raycast) vom vorigen Ziel; Schaden pro Sprung ×0.8; Boss max. 8 % Max-LP pro Sprung.
- kegel: alle lebenden Zombies in `range` und Winkel `deg` mit Sichtlinie; Schaden pro Schuss; frost → `slow(z, 0.35, 3)`; brand → `burn(z, 30, 3, player)`.
- wirbel: Aufschlagpunkt; Wirbel lebt 3 s, zieht Zombies im Radius 4 m mit 6 m/s zur Mitte, tötet Nicht-Boss nach 1 s im Kern (≤ 1,2 m); Boss: einmalig 8 % Max-LP.
- Spieler nehmen nie Schaden durch Waffen.

- [ ] Tests (RED, e2e mit `__step`): Langer Atem trifft 3 hintereinanderstehende Zombies; Kanonenrohr tötet Gruppe im Radius, Zombie in 6 m bleibt heil, Spieler daneben ohne Schaden (RF1); Blitzspule springt auf 5 verschiedene, nicht durch eine Wand (RF2); Frost-Strahler senkt Tempo auf 35 % für 3 s; Lava-Werfer: brennender Zombie stirbt durch Brand, Punkte für den Schützen genau einmal, toter Zombie bekommt keinen weiteren Schaden (RF4); Wirbel tötet 4 Zombies in 3 s, Boss lebt.
- [ ] Umsetzen, GREEN, Commit `feat: Feuerarten Durchschlag, Explosion, Kettenblitz, Kegel, Wirbel`

### Task 3: Ansicht, Effekte, Klang, Koop

**Dateien:** `src/engine/weapon-view.ts`, `src/engine/weapon-effects.ts`, `src/engine/audio.ts`, `src/engine/coop.ts`, `src/engine/game.ts`, Tests `tests/e2e/weapons.spec.ts`, `tests/e2e/coop.spec.ts`

- Ego-Ansicht: jede Waffe eigenes Platzhalter-Modell aus Grundformen (Länge, Höhe, Farbe + Merkmale: Trommel, Zielfernrohr, Doppellauf, Kühlrippen, Magazin, Spule mit Leuchten, Tank). Bis echte Modelle kommen.
- Effekte: Blitz = gezackte Linie 0,15 s; Strahl = durchsichtiger Kegel 0,1 s; Explosion = wachsende Kugel 0,4 s; Wirbel = rotierende Scheibe + Kugel. Alles MeshBasic, keine Lichter.
- Klang je Klasse (pistole, mp, gewehr, schrot, lmg, scharf, explosiv, blitz, frost, lava, wirbel).
- Koop: `effekt` wird an den Gast weitergereicht und dort gezeichnet (RF3); Gast-Wunderwaffe wirkt beim Host.
- Kiste zeigt das Waffenmodell der angebotenen Waffe statt eines gestreckten Kastens.
- [ ] Tests (RED): Ego-Ansicht baut für alle 22 Waffen ein Modell ohne Fehler; Koop: Gast feuert Blitzspule → Host-Zombies sterben, Gast bekommt `effekt`.
- [ ] Umsetzen, GREEN, Commit `feat: Waffen-Ansicht, Effekte, Klänge und Koop`

### Task 4: Abnahme

- [ ] Volle Suite grün, unabhängige Prüfung, Befunde nach Wirkung abarbeiten, Push `main`, Deploy grün, `stand.md` aktualisieren.

## Bewusst nicht hier

- Echte Waffenmodelle (freie Modelle, Lizenzklärung offen), Wandwaffen und Aufrüst-Maschine (2b), Rasenmäher-Häcksler (eigene Nahkampf-Mechanik, später), Granaten.
