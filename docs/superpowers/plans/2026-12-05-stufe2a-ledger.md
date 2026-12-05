# SDD ledger — plan: docs/superpowers/plans/2026-12-05-stufe2a-gegner.md
Pre-flight: Task 1→6 (pickKind/ZOMBIE_STATS), 2→6/7/8 (RoundManager.type/hurry/onBossDue), 3→9 (DropManager/Wallet.multiplier), 4→6/8 (applyArmorHit/HazardField), 5→6/7/8 (ZombieRenderer). Keine Konflikte gefunden.
Ruling: Plan freigegeben durch Timo („Gegner hast du freie Hand“, 05.12.2026).
Task 1: Ruling: pickKind bei alive=0 ohne Obergrenze (erster Zombie darf Sonderart sein); Feld fixedSpeed für Kriecher/Hund/Boss ergänzt.
Task 1: complete (commit 0a7c7d8, tests: zombie-types 5/5)
Task 2: Ruling: RoundManager.addExtra() ergänzt – der Boss zählt zur Runde (Runde endet erst nach Boss-Tod); Plan nannte keinen Weg dafür.
Task 2: Ruling: Alte Tests (Logik + Koop-e2e) nutzten Runde 5 als normale Runde → auf Runde 4 umgestellt, weil Runde 5 laut Plan Hunderunde ist.
Task 2: complete (commit 6765f16, tests: vitest 90/90)
Task 3: Ruling: Wallet.bonus(n) ergänzt (Boss +500, Feuerregen +400, Bretter-Blitz +200 mit Multiplikator); DropManager.remove(id) und spawn(…, id?) für Koop.
Task 3: complete (commit 4ff0227, tests: vitest 98/98)
Task 4: Ruling: HazardKind ohne 'schockwelle' – laut Plan rechnet der Boss die Schockwelle als Sofortschaden (Task 8), eine Fläche dafür wäre toter Code.
Task 4: complete (commit 6adba02, tests: vitest 105/105)
Task 5: Ruling: ZombieRenderer-Kapazität MAX_ZOMBIES+8 statt 24 (Boss + Hunde) und Arten-Teile (Helm, Weste, Glut, Hund) schon hier angelegt — spart Umbau in Task 6–8 — Kosten: kaum, ungenutzte InstancedMeshes werden erst bei Bedarf erzeugt
Task 5: complete (commits 4631e45..58d99be, tests: vitest 105/105, playwright 34/34, Draw-Calls 365→59)
Task 6: Ruling: Gullys gehören immer zur offenen Straße (Marker ohne Zone) — Graybox hat sie nur auf der Straße — Kosten: auf echten Karten könnten Kriecher in gesperrten Bereichen kommen; dann Marker-Format gully_<zone>_<nr> nachrüsten
Task 6: Ruling: Säure nur bei Tod durch Spieler (byPlayer >= 0), nicht beim Aufräumen/Gast-Entfernen — sonst Säure bei Rundenwechsel — Kosten: keine
Task 6: Ruling: Sonderfähigkeiten laufen auch bei frozen (Test-Flag) — Tests frieren Zombies nur gegen Bewegung ein — Kosten: keine
Task 6: complete (commits 58d99be..121f4a2, tests: vitest 106/106, playwright 40/40)
Task 7: Ruling: Game.drops (DropManager) schon in Task 7 angelegt, Aufnahme/Ansicht folgen in Task 9 — letzter Hund braucht den Drop — Kosten: keine
Task 7: Ruling: „nie durch Barrikaden“ = Hunde reißen keine Bretter ab und warten vor geschlossenen Fenstern (1 s, dann neu suchen); kein eigener Navmesh-Filter — Kosten: Hunde können vor einem verbretterten Fenster stehen bleiben, bis es offen ist
Task 7: Ruling: Test „Hundebiss“ ohne frozen (eingefrorene Zombies greifen nie an) — Testfehler, nicht Code — Kosten: keine
Task 7: Ruling: Knurr-Ton kommt mit Task 12 (Sounds); Meldung „Hunderunde!“ jetzt — Kosten: keine
Task 7: complete (commits 121f4a2..d355c36, tests: dogs.spec 3/3, tsc ok; ganze Suite läuft am Ende von Task 8 mit)
Task 8: Ruling: Boss-Größe über KIND_SCALE 1.35 (≈ 2,4 m) statt des Platzhalters 2.2 aus Task 5 — Spec nennt 2,4 m — Kosten: keine
Task 8: Ruling: Boss-Schlag nicht während des Ausholens — sonst Doppeltreffer im selben Moment — Kosten: gering
Task 8: Ruling: Game.spawnBoss(at?) ist öffentlich (Tests, später Koop) — Kosten: keine
Task 8: complete (commits d355c36..ed9205f, tests: vitest 106/106, playwright 49/49 inkl. Task 7)
Task 9: Ruling: Drop-Ansicht ohne PointLight (nur leuchtende Grundmaterialien + Halo) — wechselnde Lichterzahl erzwingt Shader-Neubau und Ruckler — Kosten: etwas weniger Glanz
Task 9: Ruling: Punkte-Faktor = Doppelt × Blutmond (4× möglich) — Spec schließt Kombination nicht aus — Kosten: gering
Task 9: Ruling: Boss-Kill würfelt keinen Zufalls-Drop zusätzlich zum festen Munitions-Drop — Kosten: keine
Task 9: complete (commits ed9205f..872df09, tests: drops.spec 7/7, tsc ok; ganze Suite am Ende von Task 10)
Task 10: Ruling: Freischieben prüft Wände per Rapier-Strahl (ohne kinematische Körper) und wählt die Richtung mit dem größten Abstand zu Zombies — Spec sagt nur „freieste Richtung“ — Kosten: in sehr engen Ecken evtl. kein freier Weg, dann bleibt er stehen
Task 10: Ruling: Kriechende Zombies: Kapsel abgesenkt (liegt flach) — Kosten: gering
Task 10: Ruling: Vorhandenen Fehler behoben: Hintergrund-Zeitgeber rechnete nur 0,1 s pro Tick (Spiel im verdeckten Tab bei ~2/3 Tempo, Test Prüfung #4 kippte unter Last) — jetzt ganze Zeit bis 0,5 s in 0,1-s-Schritten — Kosten: bei sehr langem Hänger springt das Spiel bis 0,5 s
Task 10: complete (commits 872df09..69b7d2c, tests: vitest 106/106, playwright 58/58 inkl. Task 9)
Task 11: Ruling: Test „Gast hat roten Himmel/Nebel“ prüft in Task 11 die Rundenart beim Gast; Himmel/Nebel-Prüfung beim Gast kommt in Task 12 (Atmosphäre gibt es erst dort) — Kosten: keine
Task 11: Ruling: Gast-Puppen bekommen HP aus dem Schnappschuss (für die Boss-Leiste) und keine eigene Panzerungslogik — Kosten: keine
Task 11: complete (commits 69b7d2c..34e3b8b, tests: vitest 106/106, playwright 59/59)
Task 12: Ruling: Atmosphäre springt sofort um (kein Überblenden) — Tests prüfen exakte Dichte; Überblenden kann später kommen — Kosten: harter Wechsel sichtbar
Task 12: Ruling: Brandspur des Lava-Zombies ohne eigenes Zischen (alle 0,5 s wäre Dauerlärm); Säure zischt — Kosten: keine
Task 12: Ruling: Töne nur auf Laufzeitfehler geprüft (Rauchtest ohne Fehler), nicht angehört — Klang muss Timo beim Spieltest beurteilen
Task 12: complete (commits 34e3b8b..bf1781c, tests: vitest 106/106, playwright 66/66)
Final review: opus-Prüfer, „Ready to merge: with fixes“, 0 Critical, 3 Important
Final: fixed Seitensprung an Wänden (unstick ohne Zombies) — Prüfung 2a #1 RED→GREEN, suite 71/71
Final: fixed Gast kann eingekeilt bleiben — Prüfung 2a #2 (coop) RED→GREEN, suite 71/71
Final: fixed Brandflächen stapeln sich bei stehendem Lava-Zombie — Prüfung 2a #3 RED→GREEN, suite 71/71
Final: Ruling: „Hunde/Boss zum Kriechen schießen“ von Minor auf Important hochgestuft (Boss dauerhaft halb so schnell = Ausnutzbar) — fixed, Prüfung 2a #4 RED→GREEN
Final: fixed (nebenbei, Minor) Kreischer-Kopf leuchtet nach dem Tod weiter — Reset in kill(), ohne eigenen Test
Final: minor (deferred): Boss kann die Gegnerzahl auf 25 heben (addExtra ohne maxAlive)
Final: minor (deferred): Hunde vor verbretterten Fenstern suchen nicht neu (warten, bis offen)
Final: minor (deferred): Boss-Leiste beim Gast falsch, wenn er den Boss erst beschädigt sieht
Final: minor (deferred): Stampfer-Rückstoß beim Gast schwächer (6 statt 8)
Final: minor (deferred): Drop-Materialien werden nicht freigegeben
Final: minor (deferred): über 32 Zombie-Instanzen (Sterbeanimation) werden einzelne kurz nicht gezeichnet
Final: Ruling (declined): Klang und harter Atmosphäre-Wechsel — Timo beurteilt beim Spieltest
Final: Ruling (declined): FPS mit gemischten Arten — Timo misst beim Spieltest (Ziel ≥ 50)
