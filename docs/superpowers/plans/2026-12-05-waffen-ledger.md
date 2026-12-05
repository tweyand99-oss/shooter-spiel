# SDD ledger — plan: docs/superpowers/plans/2026-12-05-waffen-ausbau.md
Ruling: Plan ohne Einzelfreigabe umgesetzt — Timo: „arbeite weiter … ich teste dann alles auf einmal“ (05.12.2026 18:17); alle Werte/Namen [C] — Kosten: Namen/Werte nach Test anpassen
Task 1: Ruling: Marken-Test mit Wortgrenzen (Sturmglocke enthielt „glock“) — Testfehler — Kosten: keine
Task 1: Ruling: Ego-Modelle für alle 22 Waffen schon in Task 1 (Kompilierbarkeit), Task 3 ergänzt Effekte — Kosten: keine
Task 1: Ruling: Alte Erwartungen angepasst (Stufe-3-Anteil 15 % → 20 %, Pistolen-Werte per toMatchObject) — neuer Plan — Kosten: keine
Task 1: complete (commits f2cebb1..17666bf, tests: vitest 110/110, e2e Kiste/Start 5/5)
Task 2: Ruling: Kegel-Winkel = volle Öffnung (halber Winkel deg/2); Zombies unter 1,2 m zählen immer — Kegel vorn sonst zu schmal — Kosten: gering
Task 2: Ruling: Boss-Schutz gilt für alle Wunderwaffen-Treffer (max. 8 % Max-LP je Treffer/Sprung), nicht nur Kette/Wirbel — Global Constraint „töten ihn nie sofort“ — Kosten: Lava/Frost schwach gegen Boss
Task 2: Ruling: Wirbel zieht den Boss nicht, nur einmalig Schaden — Kosten: keine
Task 2: Ruling: Mauer-Test (RF2) per Mutationsprobe nachgeschärft: erster Test schlug ohne Sichtlinie nicht an; neuer gezielter Fall tut es — Kosten: keine
Task 2: complete (commits 17666bf..f61cdf2, tests: vitest 110/110, playwright 77/77)
Task 3: Ruling: Koop-Test löst den Gast-Schuss per Maus-Ereignis ohne Bewegung aus (echter Klick verstellt den Blick um ~0,11) und spielt auf der Straße (bei (−4,3) blockierte die Hauswand) — Testaufbau — Kosten: keine
Task 3: Ruling: Blitz als leuchtende Röhren statt 1-px-Linien, Effekte starten an der Mündung — Sichtprüfung per Screenshot — Kosten: keine
Task 3: complete (commits f61cdf2..648983a, tests: weapons.spec + coop.spec grün, vorher volle Suite 80/80)
Final review: opus-Prüfer, 0 Critical, 3 Important
Final: fixed Wirbel lässt Zombies ziellos stehen (Runde endet nie) — Prüfung Waffen #1 RED→GREEN, suite 83/83
Final: fixed Gast zeigt Effekte doppelt — RF3 Waffen effectCount RED→GREEN
Final: fixed Treffer-Ereignis pro Zombie bei Strahlern — Prüfung Waffen #3 RED→GREEN
Final: fixed (minor) Explosion durch Wände — Test RED→GREEN; Wirbel-Zeit nur pro Wirbel (minor, mit #1 gelöst)
Final: Ruling: Blitz-Test erwartet jetzt 1 Treffer-Ereignis statt 6 — folgt aus Befund #3 — Kosten: keine
Final: minor (deferred): Effekte erzeugen pro Schuss neue Geometrie (GC-Last), Kiste baut beim Drehen Modelle neu
Final: minor (deferred): Blitz 0,2 s statt 0,15 s; Mündungspunkt beim Gast leicht versetzt beim Laufen
Final: minor (deferred): ein im selben Bild erschienener Zombie ist erst im nächsten Bild treffbar
Final: minor (deferred): „reisst“-Zombie kann vom Wirbel ins Haus gezogen werden
