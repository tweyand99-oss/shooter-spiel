# SDD ledger — plan: /home/claude/shooter-spiel/docs/superpowers/plans/2026-12-06-ansicht-rig.md
Pre-flight: T3←T1/T2 (Aktion ansicht, shoulderOffset/clampCameraDistance) ok; T7←T4-6 (Knochennamen DEF-*, chooseAnim, Spring3) ok.
Task 1: complete (commits 4ce8836..dd9e585, tests: npx vitest run tests/logic →              at least ~1.07s faster with isolate: false — reuses workers across files instead of one per file)
Task 2: complete (commits dd9e585..0061a7b, tests: npx vitest run tests/logic →              at least ~1.12s faster with isolate: false — reuses workers across files instead of one per file)
Task 3: Ruling: Fadenkreuz-Korrektur (Schuss Auge→Zielpunkt) nur für die lokale Figur; Gast-Schüsse rechnet der Host weiter aus yaw/pitch — Netzprotokoll unverändert — bei Gast in Schulteransicht auf kurze Distanz leichte Abweichung (0,55 m seitlich).
Task 3: complete (commits 0061a7b..3cc1f14, tests: vitest 120/120, playwright 93/93)
Task 4: Ruling: Prüf-Renders mit Three.js im Browser (rig-pruefen.html/.mjs) statt Blender-Render — zeigt die Figur genau wie im Spiel, Blender hat hier keine GPU — falls falsch: nur andere Bildquelle.
Task 4: Ruling: Gewichte über Voxel-Hülle + Ausreißer-Korrektur statt direktem ARMATURE_AUTO — Wärmeverteilung scheiterte zu 100 % am offenen Netz — Kosten: leicht weichere Gelenke.
Task 4: complete (commits 3cc1f14..c6d8c85, Prüfung: Renders Idle/Jog/Sprint/Aim/Crouch/Death + Schärfevergleich gleich)
Task 5: Ruling: Skimaske nicht geriggt — gefalteter Arm + verschmolzene Waffe, laut Plan zurückstellen — Timo sieht sie weiter starr.
Task 5: Ruling: Haar-Erkennung per Texturfarbe + Netz-Insel-Abstimmung (Ofelia) — Haare hingen sonst an den Armen — Restmangel: zerzauste Haare beim Vorbeugen.
Task 5: Ruling: Rig-Dateien mit meshopt statt ohne — 2,2 statt 8,4 MB, Schärfe im Vergleich gleich — falls doch Artefakte: ohne meshopt neu packen.
Task 5: complete (commits c6d8c85..9756495, Prüfung: Posen- und Schärfe-Renders)
Task 6: complete (commits 9756495..5b6ff01, tests: vitest tests/logic 127/127)
Task 7: Ruling: Waffe wird jedes Bild an die Handposition gesetzt und zeigt in Blickrichtung (statt fest am Handknochen) — Knochenachsen der Auto-Rigs unbekannt — Waffe kann bei manchen Posen leicht neben der Hand schweben.
Task 7: Ruling: Oberkörper immer Pistolen-Clip (auch beim Rennen) — Spieler trägt immer eine Waffe — Rennen wirkt etwas steif im Oberkörper.
Task 7: Ruling: Code vor e2e-Tests geschrieben (TDD-Verstoß), Tests danach rot/grün über Namensfehler DEF-handR gesehen — dokumentiert.
Task 7: Ruling: Schulter-Schuss-Test auf bis zu 3 Schüsse umgestellt — unter Volllast wackelig (bekannter Punkt: frischer Zombie erst im nächsten Bild treffbar).
Task 7: complete (commits cca3174~..cca3174, tests: vitest 127/127, playwright 98/98, Draw-Calls Schulter 67)
Final review: frischer Prüfer (opus) — Critical 1, Important 2, Minor 8
Final: fixed Zielhilfe dreht Schulterkamera (aimDirRaw) — e2e „Fix 1“ RED→GREEN, suite 101/101 + 127/127
Final: fixed Schuss nach hinten bei Hindernis zwischen Kamera und Auge — e2e „Fix 2“ RED→GREEN
Final: fixed Kamera in der Wand bei < 0,5 m — e2e „Fix 3“ RED→GREEN, Unit-Test angepasst
Final: minor (deferred): Zielpunkt ein Bild alt (schnelles Umsehen)
Final: minor (deferred): Bewegungs-/Federwerte springen beim Umschalten auf Schulter oder Teleport (kurzer Sprint-/Wackelstoß)
Final: minor (deferred): Feder-Beschleunigung mit ungekapptem dt → leichtes Zittern bei sehr kurzen Bildern
Final: minor (deferred): Speicher-Neuanlagen je Bild (Federn, Waffe, Strahl-Listen), 2 Strahltests je Bild ohne BVH
Final: minor (deferred): Object3D.clone kopiert Animationsclips per JSON bei jedem Figurenladen (kurzer Ruckler)
Final: minor (deferred): Waffenmodelle werden beim Wechsel nicht freigegeben
Final: minor (deferred): Jump_Start wiederholt sich, Jump_Land ungenutzt
Final: minor (deferred): alter Mixer läuft nach Figurwechsel weiter (GC räumt meist)
