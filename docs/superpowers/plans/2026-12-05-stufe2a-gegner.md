# Zombie-Modus Stufe 2a („Gegner und Spannung“) – Bauplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Mehr Abwechslung und Spannung pro Runde: fünf Sonder-Zombies, Mutanten-Hunde in Hunderunden, ein Boss ab Runde 10, Sonderrunden (Nebel, Blutmond, Munitionsmangel) und Drops. Dazu spürbar weniger Last bei vielen Zombies und Körper-Blocken zwischen Spieler und Zombie.

**Architektur:**

- Neue reine Logik in `src/logic/`: Zombie-Arten, Sonderrunden, Drops, Rüstung, Gefahrenflächen. Testbar mit Vitest, ohne Three.js.
- `src/engine/zombies.ts` bekommt Verhalten pro Art. Die Darstellung wandert in einen neuen `zombie-renderer.ts`: ein `InstancedMesh` pro Körperteil für alle Zombies, dazu unsichtbare Trefferkapseln für den Raycast.
- Im Koop bleibt der Host maßgeblich. Schnappschüsse tragen zusätzlich Art und Rüstung, Drops und Gefahrenflächen gehen als Ereignisse.

**Tech-Stack:** wie Stufe 1 (TypeScript, Vite, Vitest, Playwright, three, Rapier, recast-navigation, PeerJS). Keine neuen Abhängigkeiten.

**Spec:** `shooter-spiel/design.md` im Projekt „Hobby“, Abschnitt 3 „Zombies“ und „Kern-Gameplay → Drops“. Reihenfolge laut Absprache vom 05.12.2026: Stufe 2a = Gegner + Leistung, 2b = Automaten/Fallen/Aufrüst-Maschine, 2c = Bunker/Auto/Wetter.

## Global Constraints

- Nur PC-Browser (Chrome/Edge/Firefox aktuell). Jede Aktion mit Maus/Tastatur **und** Controller.
- Ziel-Leistung auf Intel UHD (i5-1035G1): stabil 60 FPS auf Niedrig und Mittel, mindestens 30 FPS auf Hoch – auch mit 24 Zombies gleichzeitig.
- Höchstens 24 gleichzeitig lebende Gegner (Zombies + Hunde + Boss zusammen).
- Alle Texte im Spiel auf Deutsch. Keine Namen, Logos, Sounds oder Karten-Layouts aus Call of Duty.
- Assets nur CC0/CC-BY oder selbst erzeugt; Einträge in `public/assets/LIZENZEN.md`.
- Lava-Zombie **explodiert nicht** [T].
- Alle Zahlenwerte unten sind [C] – Vorschläge, beim Spieltest mit Timo justierbar. Sie stehen gesammelt in den jeweiligen `*_STATS`/`*_CONFIG`-Konstanten.
- Bestehende 78 Logik- und 33 Browser-Tests bleiben grün. Volle Browser-Suite vor jedem Push; auf GitHub nur Logik + Start/Menü-Rauchtest (keine GPU dort).

## Review Focus

1. **Zombie stirbt, während er gerade Sonderverhalten ausführt** (Kreischer mitten im Schrei, Brocken platzt am Fenster, Boss im Stampfer): keine Folge-Effekte von toten Zombies, keine hängenden Zeitgeber. → Test in Task 6 und Task 8.
2. **Rundenwechsel, während Gefahrenflächen oder Drops liegen:** Flächen laufen normal aus, Drops bleiben bis Ablauf liegen; „Doppelte Punkte“ läuft über den Rundenwechsel weiter. → Test in Task 3 und Task 6.
3. **Gast im Koop bei Sonderrunden:** Gast sieht dieselbe Zombie-Art, Rüstung, Nebel/Blutmond und Drops wie der Host; Drop-Aufnahme durch den Gast wirkt für beide. → Test in Task 11.
4. **Bildschirm-Kill während der Boss lebt:** Boss bekommt nur Schaden (25 % seiner Max-LP), stirbt nicht sofort. → Test in Task 9.
5. **Spieler wird von Zombies eingekeilt** (Körper-Blocken in einer Ecke): Er darf nicht dauerhaft festhängen; nach spätestens 1 s Gedränge wird er freigeschoben. → Test in Task 10.

---

## Dateistruktur (neu bzw. geändert)

```
src/logic/
  zombie-types.ts     Arten, Werte, Auswahl je Runde
  special-rounds.ts   Rundentyp (normal/hunde/nebel/blutmond/munitionsmangel/boss)
  drops.ts            Drop-Wurf, aktive Effekte, Ablauf
  armor.ts            Rüstungs-Treffer (Helm/Weste)
  hazards.ts          Gefahrenflächen (Pfütze, Brandspur, Stampfer-Schockwelle)
  rounds.ts           (geändert) Rundentyp, Hundezahl, Boss-Auslöser
  economy.ts          (geändert) Punkte-Multiplikator
  map-markers.ts      (geändert) gully_* Marker
  net-protocol.ts     (geändert) Art/Rüstung/Rundentyp im Schnappschuss
src/engine/
  zombie-renderer.ts  InstancedMesh-Darstellung + Trefferkapseln
  zombies.ts          (geändert) Verhalten je Art, Hunde, Boss
  drops-view.ts       Drop-Symbole in der Welt
  game.ts             (geändert) Anbindung, Drops, Sonderrunden, Körper-Blocken
  graybox-map.ts      (geändert) 3 Gullys
  audio.ts            (geändert) neue Geräusche
src/ui/hud.ts         (geändert) Boss-Leiste, Drop-Anzeige, Sonderrunden-Meldung
```

---

### Task 1: Zombie-Arten

**Dateien:** Anlegen `src/logic/zombie-types.ts`, `tests/logic/zombie-types.test.ts`

**Schnittstellen – erzeugt:**
- `type ZombieKind = 'normal'|'kreischer'|'brocken'|'kriecher'|'gepanzert'|'lava'|'hund'|'boss'`
- `ZOMBIE_STATS: Record<ZombieKind, { hpFactor: number; speedFactor: number; minRound: number; weight: number; label: string }>`
- `pickKind(round: number, rng: () => number, specialsAlive: number, alive: number): ZombieKind` – nur für normale Runden; liefert nie `hund`/`boss`.

Werte [C]:

| Art | hpFactor | speedFactor | minRound | weight | label |
|---|---|---|---|---|---|
| normal | 1 | 1 | 1 | Rest | Zombie |
| kriecher | 0.6 | – (fest 2.2 m/s, kriecht) | 3 | 0.10 | Kriecher |
| kreischer | 0.8 | 1.1 | 4 | 0.08 | Kreischer |
| brocken | 2.0 | 0.75 | 5 | 0.08 | Fetter Brocken |
| lava | 1.2 | 1 | 6 | 0.08 | Lava-Zombie |
| gepanzert | 1.0 | 0.9 | 7 | 0.07 | Gepanzerter |
| hund | 0.4 | – (fest 6.5 m/s) | – | 0 | Mutanten-Hund |
| boss | 25 × Spielerzahl | – (fest 2.6 m/s) | 10 | 0 | Schlackenriese (Namensvorschlag) |

Sonder-Zombies höchstens 30 % der Lebenden (`specialsAlive >= ceil(alive * 0.3)` → `normal`).

- [ ] **Schritt 1:** Tests:
  - Runde 2: 10.000 Würfe → nur `normal`.
  - Runde 7: alle fünf Sonderarten kommen vor; Anteil `normal` zwischen 55 % und 65 %.
  - `pickKind(9, rng, 3, 10)` → immer `normal` (Obergrenze 30 %).
  - `pickKind` liefert nie `hund` oder `boss`.
- [ ] **Schritt 2:** Laufen lassen → FAIL.
- [ ] **Schritt 3:** Umsetzen.
- [ ] **Schritt 4:** `npx vitest run tests/logic/zombie-types.test.ts` → PASS.
- [ ] **Schritt 5:** Commit `feat: Zombie-Arten mit Rundenfreischaltung`

### Task 2: Sonderrunden

**Dateien:** Anlegen `src/logic/special-rounds.ts`, `tests/logic/special-rounds.test.ts`; Ändern `src/logic/rounds.ts`, `tests/logic/rounds.test.ts`

**Schnittstellen – erzeugt:**
- `type RoundType = 'normal'|'hunde'|'nebel'|'blutmond'|'munitionsmangel'`
- `roundType(round: number, rng: () => number): RoundType`
- `dogCount(round: number, players: 1|2): number`
- `isBossRound(round: number): boolean`
- `RoundManager` neu: `type: RoundType` (wird beim Rundenstart gewürfelt), `onBossDue(cb: () => void)` (feuert genau einmal, wenn in einer Boss-Runde 50 % der Runde getötet sind), `hurry(n: number)` (die nächsten `n` Spawns ohne Wartezeit – für den Kreischer), Konstruktor `new RoundManager(players, rng = Math.random)`.

Regeln [C]:
- Hunderunde fest: Runde 5, 11, 17, … (`r >= 5 && (r - 5) % 6 === 0`). Statt Zombies kommen `dogCount = round((6 + 2·⌊(r−5)/6⌋) × (Spieler = 2 ? 1.5 : 1))` Hunde. Der letzte Hund lässt immer „Volle Munition“ fallen.
- Boss-Runden: 10, 20, 30, … Der Boss kommt **zusätzlich** zu den Zombies, sobald 50 % der Runde getötet sind. Eine Boss-Runde ist nie Hunderunde und hat keine Zufalls-Sonderrunde.
- Sonst Zufall, höchstens eine pro Runde: Nebel ab Runde 8 (15 %), Munitionsmangel ab Runde 9 (10 %), Blutmond ab Runde 12 (10 %). Prüfreihenfolge: Blutmond, Munitionsmangel, Nebel.
- Blutmond: alle Zombies `rennen`, Punkte × 2. Nebel: Nebeldichte 0.06 statt 0.015. Munitionsmangel: keine Drops.

- [ ] **Schritt 1:** Tests:
  - `roundType(5, any) === 'hunde'`, `roundType(11, any) === 'hunde'`, `roundType(6, () => 0) !== 'hunde'`.
  - `roundType(7, () => 0) === 'normal'` (vor Runde 8 kein Zufall).
  - `roundType(12, () => 0) === 'blutmond'`; `roundType(10, () => 0) === 'normal'` (Boss-Runde).
  - `dogCount(5, 1) === 6`, `dogCount(11, 2) === 12`.
  - RoundManager mit Start in Runde 10, 2 Spieler: `onBossDue` feuert genau einmal, nachdem `remaining` auf die Hälfte gefallen ist.
  - RoundManager Runde 5: `remaining === dogCount(5, players)`, `type === 'hunde'`.
  - `hurry(2)` → die nächsten zwei `update(0.01)`-Aufrufe liefern `'spawn'`, danach gilt wieder der Spawn-Abstand.
- [ ] **Schritt 2:** FAIL.
- [ ] **Schritt 3:** Umsetzen. `RoundManager.update` liefert bei Hunderunden weiter `'spawn'`; welche Art gespawnt wird, entscheidet die Spielsteuerung anhand `type`.
- [ ] **Schritt 4:** `npx vitest run tests/logic/special-rounds.test.ts tests/logic/rounds.test.ts` → PASS (alte Rundentests unverändert grün).
- [ ] **Schritt 5:** Commit `feat: Sonderrunden und Boss-Auslöser`

### Task 3: Drops und Punkte-Multiplikator

**Dateien:** Anlegen `src/logic/drops.ts`, `tests/logic/drops.test.ts`; Ändern `src/logic/economy.ts`, `tests/logic/economy.test.ts`

**Schnittstellen – erzeugt:**
- `type DropKind = 'munition'|'doppelt'|'feuerregen'|'bretter'`
- `DROP_CONFIG = { chance: 0.03, maxPerRound: 4, lifeSec: 25, blinkSec: 5, pickupRadius: 1.2, doubleSec: 30, feuerregenPoints: 400, bretterPoints: 200, bossDamageShare: 0.25 }`
- `class DropManager { roll(rng, roundType: RoundType): DropKind | null; newRound(): void; spawn(kind, pos): Drop; update(dt): Drop[] /* abgelaufene */; tryPickup(pos): Drop | null; doubleActive: boolean; doubleLeft: number; activateDouble(): void; drops: Drop[] }` mit `interface Drop { id: number; kind: DropKind; pos: Vec3; left: number }`
- `Wallet.multiplier: number` (Standard 1); `earn` multipliziert.

Namen auf dem Bildschirm [C]: „Volle Munition“, „Doppelte Punkte“, „Feuerregen“ (tötet alle Zombies), „Bretter-Blitz“ (alle Barrikaden voll).

- [ ] **Schritt 1:** Tests:
  - Bei `roundType 'munitionsmangel'` liefert `roll` nie einen Drop.
  - Höchstens 4 Drops pro Runde, `newRound()` setzt zurück.
  - Drop läuft nach 25 s ab und wird von `update` zurückgegeben.
  - `tryPickup` nur innerhalb 1.2 m.
  - Review Focus 2: `activateDouble()`, dann `newRound()` → `doubleActive` bleibt; nach 30 s aus.
  - Wallet: `multiplier = 2`, `earn('kill')` → +120.
- [ ] **Schritt 2:** FAIL.
- [ ] **Schritt 3:** Umsetzen. Verteilung der Drop-Art gleich (je 25 %).
- [ ] **Schritt 4:** PASS (auch alte Economy-Tests).
- [ ] **Schritt 5:** Commit `feat: Drops und doppelte Punkte`

### Task 4: Rüstung und Gefahrenflächen (Logik)

**Dateien:** Anlegen `src/logic/armor.ts`, `src/logic/hazards.ts`, `tests/logic/armor.test.ts`, `tests/logic/hazards.test.ts`

**Schnittstellen – erzeugt:**
- `interface Armor { helm: number; weste: number }` und `newArmor(round: number): Armor` (Helm `150 + 40·r`, Weste `200 + 60·r` [C])
- `applyArmorHit(a: Armor, zone: HitZone, dmg: number): { hpDamage: number; broke: 'helm'|'weste'|null }` – Kopf trifft Helm, Körper trifft Weste; Glieder gehen immer aufs Leben. Solange das Teil hält, geht **kein** Schaden aufs Leben; Überschuss beim Brechen geht aufs Leben.
- `type HazardKind = 'saeure'|'brand'|'schockwelle'`; `class HazardField { add(kind, pos, radius, dps, ttl): void; update(dt): void; damageAt(pos: Vec3): number /* Schaden pro Sekunde, Summe */; list: {kind; pos; radius; left}[] }`
- Werte [C]: Säure (Brocken-Tod) r 2 m, 15 LP/s, 6 s. Brand (Lava-Spur, alle 0.5 s) r 0.8 m, 10 LP/s, 4 s. Schockwelle wird nicht als Fläche, sondern als Sofortschaden im Boss gerechnet (Task 8).

- [ ] **Schritt 1:** Tests:
  - Helm 300: Kopfschuss 80 → `hpDamage 0`, Helm 220. Kopfschuss 250 auf Helm 220 → `broke 'helm'`, `hpDamage 30`.
  - Glied-Treffer → voller Schaden aufs Leben, Rüstung unverändert.
  - `damageAt` innerhalb zweier überlappender Flächen = Summe; außerhalb 0; nach Ablauf 0.
  - Höchstens 40 Flächen gleichzeitig (älteste fliegt raus) – Leistung.
- [ ] **Schritt 2:** FAIL. **Schritt 3:** Umsetzen. **Schritt 4:** PASS.
- [ ] **Schritt 5:** Commit `feat: Rüstung und Gefahrenflächen`

### Task 5: Zombie-Darstellung mit Instancing (Leistung)

**Dateien:** Anlegen `src/engine/zombie-renderer.ts`, `tests/e2e/perf.spec.ts`; Ändern `src/engine/zombies.ts`

**Schnittstellen:**
- Erzeugt: `class ZombieRenderer { constructor(scene: Object3D, max = 24); add(id: number, kind: ZombieKind): ZombieVisual; remove(id: number): void; update(): void }`, wobei `ZombieVisual` die bisher genutzten Gelenk-Objekte bereitstellt: `root: Object3D` (Position/Drehung/Kippen), `limbs: { arm_l, arm_r, bein_l, bein_r }: Object3D`, `parts: Mesh[]` (unsichtbare Trefferkapseln mit `userData { zombieId, zone, part }`), `setBoard(visible)`, `setArmor(helm: boolean, weste: boolean)`, `hideLimb(name)`.
- Verbraucht von: `ZombieSystem` (ersetzt `buildZombieMesh`), Hunde und Boss (Task 7/8) als eigene Teile-Sätze.

Umsetzung: Pro Körperteil ein `InstancedMesh` (max. 24 Instanzen), Farbe je Art über `instanceColor`. Die Logik bewegt weiterhin unsichtbare `Object3D`-Gelenke; `update()` kopiert deren `matrixWorld` in die Instanzen. Schatten nur für den Rumpf. Raycast trifft die unsichtbaren Kapseln (Raycaster prüft Sichtbarkeit nicht).

- [ ] **Schritt 1:** Rauchtest `perf.spec.ts`: 24 Zombies spawnen (Stufe „mittel“ fest), nach 1 s gilt `renderer.three.info.render.calls < 120`. Bisher ≈ 366.
- [ ] **Schritt 2:** FAIL (Ist-Wert notieren).
- [ ] **Schritt 3:** Umsetzen. Zusätzlich: Lava-Punktlichter aus auf „niedrig“; HUD schreibt DOM nur bei geänderten Werten (`hud.ts`).
- [ ] **Schritt 4:** `perf.spec.ts` PASS und **alle** bisherigen Browser-Tests grün (Raycast-Kopfschuss, Kriechen, Bretter).
- [ ] **Schritt 5:** Commit `perf: Zombies mit Instancing, weniger Draw-Calls`

### Task 6: Verhalten der Sonder-Zombies

**Dateien:** Ändern `src/engine/zombies.ts`, `src/engine/game.ts`, `src/logic/map-markers.ts`, `src/engine/graybox-map.ts`; Tests `tests/e2e/special-zombies.spec.ts`, `tests/logic/map-markers.test.ts`

**Schnittstellen:**
- Verbraucht: `ZOMBIE_STATS`, `pickKind` (Task 1), `applyArmorHit`, `newArmor`, `HazardField` (Task 4), `ZombieRenderer` (Task 5).
- Erzeugt: `ZombieSystem.spawn(at, health, speed, via?, id?, kind: ZombieKind = 'normal')`; `Zombie.kind`, `Zombie.armor?: Armor`; `ZombieSystem.onScream(cb: (z) => void)`; `ZombieSystem.hazards: HazardField`; `MapData.gullies: Vec3[]` aus Markern `gully_*`.

Verhalten [C]:
- **Kreischer:** ist ein Spieler näher als 15 m, schreit er (höchstens alle 12 s): `onScream` → Spielsteuerung setzt den Spawn-Zeitgeber auf 0 für die nächsten **2** Zombies der Runde (keine Extra-Zombies, nur früher). Sichtbar: Kopf leuchtet kurz auf.
- **Fetter Brocken:** beim Tod Säurefläche (Task-4-Werte) an seiner Position.
- **Kriecher:** spawnt an einem `gully_*` der offenen Zonen, kriecht von Anfang an (flach, niedrige Trefferkapseln), 2.2 m/s.
- **Gepanzerter:** Helm/Weste sichtbar; Treffer laufen über `applyArmorHit`; beim Brechen fällt das Teil ab (Instanz ausgeblendet), Ton.
- **Lava-Zombie:** glüht; alle 0.5 s Brandfläche an seiner Position; **keine Explosion**.
- Gefahrenflächen schaden nur Spielern (wie Lava-Risse, `takeDamage(dps · dt)`), sichtbar als flache Scheiben (Säure grün, Brand orange).
- Graybox: 3 Gullys auf der Straße (`gully_1` (-8, 0, -4), `gully_2` (6, 0, 5), `gully_3` (14, 0, -6)).

- [ ] **Schritt 1:** Tests:
  - Logik: `parseMarkers` erkennt `gully_*` → `gullies`.
  - e2e: Gepanzerter mit Helm 300: ein Kopfschuss (80) → `hp` unverändert; nach Bruch sinkt `hp`.
  - e2e: Brocken stirbt → Spieler in 1 m Abstand verliert in 1 s 12–18 LP.
  - e2e: Lava-Zombie läuft 3 s → mindestens 4 Brandflächen; `kind 'lava'` erzeugt beim Tod **keine** Fläche mit Radius > 1 m.
  - e2e Review Focus 1: Kreischer und Lava-Zombie sterben → danach keine neuen Schreie/Brandflächen von ihnen.
  - e2e: Kriecher spawnt nur an Gullys und hat `crawling === true`.
- [ ] **Schritt 2:** FAIL. **Schritt 3:** Umsetzen; in normalen Runden wählt `Game.spawnZombie` die Art per `pickKind`.
- [ ] **Schritt 4:** PASS + alle bisherigen Tests.
- [ ] **Schritt 5:** Commit `feat: Sonder-Zombies Kreischer, Brocken, Kriecher, Gepanzerter, Lava-Zombie`

### Task 7: Mutanten-Hunde und Hunderunde

**Dateien:** Ändern `src/engine/zombies.ts`, `src/engine/zombie-renderer.ts`, `src/engine/game.ts`; Test `tests/e2e/dogs.spec.ts`

**Schnittstellen:** verbraucht `roundType`, `dogCount` (Task 2); erzeugt Art `hund` im `ZombieSystem` (eigener Teile-Satz: Rumpf, Kopf, 4 Beine).

Verhalten [C]: 6.5 m/s, LP = 40 % von `zombieHealth(r)`, Biss 25 Schaden, Reichweite 1.1 m, Abklingzeit 0.8 s, gehen nie durch Barrikaden (spawnen an Straßen-Spawns, jagen direkt), Spawn-Abstand 1 s. Rundenbeginn mit Meldung „Hunderunde!“ und Knurr-Ton. Letzter Hund → Drop „Volle Munition“.

- [ ] **Schritt 1:** e2e: Runde 5 per `rounds.startAt(5)` → nur `kind 'hund'` spawnt, Anzahl = `dogCount`; letzter getöteter Hund erzeugt Drop `munition`; ein Hund aus 10 m erreicht den Spieler in unter 3 s.
- [ ] **Schritt 2:** FAIL. **Schritt 3:** Umsetzen. **Schritt 4:** PASS.
- [ ] **Schritt 5:** Commit `feat: Mutanten-Hunde und Hunderunde`

### Task 8: Boss „Schlackenriese“

**Dateien:** Ändern `src/engine/zombies.ts`, `src/engine/zombie-renderer.ts`, `src/engine/game.ts`, `src/ui/hud.ts`; Test `tests/e2e/boss.spec.ts`

**Schnittstellen:** verbraucht `isBossRound`, `onBossDue` (Task 2), `HazardField` nicht; erzeugt Art `boss`.

Verhalten [C]: 2,4 m groß, LP = `25 × Spielerzahl × zombieHealth(r)`, 2.6 m/s, Schlag 60 Schaden (Reichweite 2 m, Abklingzeit 1.6 s). Alle 8 s „Stampfer“: 1 s Ausholen (sichtbar), dann Schockwelle Radius 4 m, 40 Schaden + Rückstoß. Reißt Barrikaden in einem Schlag komplett ab. Spawnt am Straßen-Spawn mit größtem Abstand zu den Spielern. Tod: jeder verbundene Spieler +500 Punkte, Drop „Volle Munition“. HUD: Lebensleiste oben mittig mit Namen.

- [ ] **Schritt 1:** e2e: Runde 10 starten, Hälfte der Zombies töten (`zombies.hit` direkt) → genau ein `kind 'boss'` erscheint; Stampfer trifft Spieler in 3 m (LP −40), Spieler in 5 m nicht; Boss-Tod → Punkte +500 und Drop `munition`; Review Focus 1: Boss stirbt während des Ausholens → keine Schockwelle danach.
- [ ] **Schritt 2:** FAIL. **Schritt 3:** Umsetzen. **Schritt 4:** PASS.
- [ ] **Schritt 5:** Commit `feat: Boss Schlackenriese ab Runde 10`

### Task 9: Drops im Spiel

**Dateien:** Anlegen `src/engine/drops-view.ts`; Ändern `src/engine/game.ts`, `src/ui/hud.ts`, `src/engine/audio.ts`; Test `tests/e2e/drops.spec.ts`

**Schnittstellen:** verbraucht `DropManager`, `Wallet.multiplier` (Task 3); erzeugt `Game.drops: DropManager`, Ereignis `{ kind: 'drop'; action: 'neu'|'weg'|'genommen'; id; drop?; by? }`.

Wirkung:
- Volle Munition: alle Waffen aller Spieler `refill()`.
- Doppelte Punkte: `multiplier = 2` für alle Spieler, 30 s, HUD zeigt Symbol mit Restsekunden.
- Feuerregen: alle lebenden Zombies und Hunde sterben (zählen als Kills ohne Einzelpunkte), Aufheber +400; Boss nur −25 % Max-LP (Review Focus 4).
- Bretter-Blitz: alle Barrikaden voll, Aufheber +200.
- Ansicht: schwebendes, sich drehendes Symbol mit Leuchten, blinkt in den letzten 5 s.

- [ ] **Schritt 1:** e2e: Drop per `game.drops.spawn` neben den Spieler legen → Aufnahme beim Hineinlaufen; jede der vier Wirkungen einzeln geprüft; Feuerregen mit lebendem Boss → Boss lebt, LP −25 %; Blutmond (`rounds.type = 'blutmond'`) → Kill gibt 120 statt 60.
- [ ] **Schritt 2:** FAIL. **Schritt 3:** Umsetzen; Kill-Drops über `drops.roll` in `onZombieKilled`. **Schritt 4:** PASS.
- [ ] **Schritt 5:** Commit `feat: Drops im Spiel`

### Task 10: Körper-Blocken

**Dateien:** Ändern `src/engine/zombies.ts`, `src/engine/game.ts`; Test `tests/e2e/blocking.spec.ts`

Umsetzung [C]: jeder lebende Zombie/Hund/Boss hat einen kinematischen Rapier-Kapsel-Collider (Radius 0.3 / Hund 0.3 / Boss 0.7), der jeden Frame auf die Zombie-Position gesetzt wird. Der Spieler-Controller stößt daran an. Steckt ein Spieler länger als 1 s in einem Gedränge ohne Bewegung (Wunschrichtung ≠ 0, tatsächliche Bewegung < 0.05 m), wird er um 0.6 m in die freieste Richtung geschoben (Review Focus 5).

- [ ] **Schritt 1:** e2e: eingefrorener Zombie 3 m vor dem Spieler, 1.5 s W halten → Abstand bleibt ≥ 0.55 m. Spieler von 4 eingefrorenen Zombies umringt + W gedrückt → nach spätestens 1.5 s hat er sich mindestens 0.5 m bewegt.
- [ ] **Schritt 2:** FAIL. **Schritt 3:** Umsetzen; Collider beim Tod sofort entfernen. **Schritt 4:** PASS + alle Bewegungs- und Tür-Tests.
- [ ] **Schritt 5:** Commit `feat: Spieler und Zombies blockieren sich`

### Task 11: Koop für die neuen Gegner

**Dateien:** Ändern `src/logic/net-protocol.ts`, `tests/logic/net-protocol.test.ts`, `src/engine/game.ts`, `src/engine/coop.ts`; Test `tests/e2e/coop.spec.ts`

**Schnittstellen:** `SnapZombie` bekommt `k: number` (Index in `ZombieKind`-Liste) und `a: number` (Bit 0 Helm da, Bit 1 Weste da). Schnappschuss bekommt `roundType: number`, `doubleLeft: number`. Ereignisse: `drop`, `gefahr` (`{kind, pos, radius, ttl}`), `schrei`, `stampfer`.

- [ ] **Schritt 1:** Tests:
  - Logik: `decode(encode(m))` mit neuen Feldern; Schnappschuss mit 24 Zombies bleibt < 1.200 Byte.
  - e2e (lokal, 2 Tabs) Review Focus 3: Host spawnt Gepanzerten → Gast zeigt `kind 'gepanzert'` mit Helm; Host bricht Helm → beim Gast weg. Host setzt Blutmond → Gast hat roten Himmel/Nebel. Drop neben dem Gast → Gast hebt auf → beide Spieler haben `multiplier 2`.
- [ ] **Schritt 2:** FAIL. **Schritt 3:** Umsetzen. **Schritt 4:** PASS.
- [ ] **Schritt 5:** Commit `feat: Koop für Sonder-Zombies, Boss und Drops`

### Task 12: Atmosphäre und Töne

**Dateien:** Ändern `src/main.ts`, `src/engine/renderer.ts`, `src/engine/audio.ts`, `src/ui/hud.ts`; Test `tests/e2e/atmosphere.spec.ts`

Inhalt [C]:
- Sonderrunden-Meldung groß in der Mitte („Hunderunde!“, „Nebelrunde“, „Blutmond – doppelte Punkte!“, „Munitionsmangel – keine Drops“).
- Nebel: Dichte 0.06 während Nebelrunde, danach zurück. Blutmond: Himmel und Nebel rötlich, Sirene tiefer.
- Neue Töne (im Code erzeugt): Kreischer-Schrei, Brocken-Platzen, Säure-Zischen, Hund knurren/bellen, Boss-Brüllen und Stampfer-Dröhnen, Drop-Erscheinen, Drop-Aufnahme, Helm bricht.
- Krähen fliegen auf (Design): außerhalb dieser Stufe, nicht umsetzen.

- [ ] **Schritt 1:** e2e: `rounds.type = 'nebel'` → `scene.fog.density === 0.06`; danach `'normal'` → 0.015. Meldungstext für jede Sonderrunde erscheint.
- [ ] **Schritt 2:** FAIL. **Schritt 3:** Umsetzen. **Schritt 4:** PASS.
- [ ] **Schritt 5:** Commit `feat: Sonderrunden-Atmosphäre und neue Töne`

### Task 13: Abnahme

- [ ] **Schritt 1:** Volle Suite: `npx vitest run` und `CHROME_PATH=/usr/bin/google-chrome npx playwright test` → alles grün.
- [ ] **Schritt 2:** Unabhängige Prüfung (frischer Prüfer) über den ganzen Zweig, Befunde wie in Stufe 1 behandeln.
- [ ] **Schritt 3:** Push auf `main`, GitHub-Lauf grün, Seite aktualisiert.
- [ ] **Schritt 4:** Timo spielt bis mindestens Runde 11 (Boss und zweite Hunderunde). Ziel: FPS ≥ 50 auf „Auto“, Rückmeldung zu Schwierigkeit und Werten.
- [ ] **Schritt 5:** `stand.md` im Projekt aktualisieren.

---

## Bewusst nicht in Stufe 2a

- Automaten, Fallen, Aufrüst-Maschine, Wandwaffen, Werkbank (→ 2b)
- Bunker, Teleporter, fahrbares Auto, Wetter, Tageszeit, Zerfall, Krähen (→ 2c)
- Helfer, Wunderwaffe, Granaten, Wiederbeleben (→ später)
- Echte Figuren-Modelle (sobald Timo freie Modelle hat)
