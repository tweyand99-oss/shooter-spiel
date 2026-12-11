# Übergabe zwischen den KIs

Neueste Einträge oben. Jede KI trägt am Ende ihrer Sitzung hier ein, was sie getan hat.

---

## 11.12.2026 (nachmittags) – Claude

**Erledigt:**
- **Marcos Lounge** als fünfter Raum (Kesselhaus-Nordwand, Durchgang x 25; Stromkästen dafür nach x 35/36 verschoben). Die erkennbaren Marvel-/One-Piece-Figuren im Regal sind per Blender-Skript (`/home/claude/neu11/marco/umfaerben2.py`, nicht im Repo) umgefärbt: Helligkeit grob verpixelt (Embleme/Stern weg), je Figur eigene Kostümfarben in 3 Toon-Stufen. Ergebnis: eigene, bunte Comic-/Anime-Figuren ohne Vorbild.
- **Mikes Tresor:** Die runde Tresortür im Diorama führt jetzt durch die Nordwand (Durchgang 2 m bei x −34,4) in einen **Tresorraum** (x −38…−31, z 43…49): Stahlwände, zwei Tische mit Goldbarren (ein InstancedMesh), Geldpaletten, Militärkiste. `dioramaRoom` hat dafür `hinten` (Durchgang in der Gegenwand) und `freiExtra` (weitere freie Gänge).
- Test „Diorama-Räume“ prüft jetzt auch Marco und den Weg durch die Tresortür.

---

## 11.12.2026 (mittags) – Claude

**Erledigt (restliche Meshy-Modelle aus `G:\3D-Dateien\Siedlung Glutfried shooter`):**
- Mystery-Box (Waffenkiste), Schlackepresse (Station), Hochofen, Gießpfanne, Dampfkessel (×3), Sattelzug (Hof), Container (Hof + Bahnhof), Güterwagen + offener Wagen (Bahnhof), bewaffneter Stapler (Lager), Kampf-Hypercar (Bahnhof), Zombie-Käfig + Laborregal (Verwaltung). Die alten Kästen/Zylinder bleiben als unsichtbare Kollision (`mat.huelle`), die Modelle liegen darüber (`fit`/`stretch` in `PropPlacement`).
- **Diorama-Räume** [Timo: „eigenständige betretbare Räume“, frei begehbar, ca. 8 × 8 m, nur Atmosphäre + Deckung]: Tresor (Mike, an der Verwaltung, Durchgang x −34), Wiesel (Sascha, an der Lagerhalle, x −4), Hypercar-Werkstatt (am Bahnhof, x 28), Server-Lounge (am Kesselhaus, z 51). Neue Öffnungsart `offen` (4 m) in `wall()`. Möbel blockieren über eine unsichtbare Kollisionskopie (`collide`: ohne Teile unter 0,35 m, mit freiem 2-m-Gang `clear` vom Durchgang zur Raummitte). Bodenplatte der Dioramen wird über `sinkFrac` versenkt.
- Neuer Test „Diorama-Räume: frei begehbar“; Bildertest-Ansichten `raum-*` und `meshy-*`.

**Offen:** Hyster-Schriftzug am Stapler. Golden Shoreline in A-Pose.

---

## 11.12.2026 – Claude

**Erledigt (Timos Meshy-Lieferung vom 11.12.):**
- Figuren **Crimson**, **Scarlet**, **Sunny** (Meshy, Quad-Remesh) mit `riggen.py` geriggt, inkl. Brust-/Po-Federknochen (Federphysik greift automatisch über `DEF-brust*`/`DEF-po*`). Landmarken in `assets-quelle/figuren/landmarken/{crimson,scarlet,blond}.json` (abgelesen aus Raster-Ansichten). Wählbar in `FIGURES`/`FIGURE_IDS`; e2e-Test prüft alle Meshy-Figuren auf Animation + ≥ 4 Federknochen.
- **Golden Shoreline nicht eingebaut:** Arme hängen eng am Körper, Hände berühren die Oberschenkel → Haut reißt beim Bewegen (große Flächen zwischen Arm und Bein, auch mit vollem Netz). Braucht eine A-Pose-Fassung.
- **Midnight Allure / Midnight Portrait abgelehnt** (Oberkörper frei bzw. nackt – AGENTS.md: keine Nacktheit). Kopien gelöscht.
- Modelle (`public/assets/modelle/meshy_*.glb`, zusammen 2,3 MB; Stationen mit 512-px-Texturen, Tor 1024 px): Westen-, Spezialwaffen-, Perk-Station (alle Perk-Automaten gleich, unterscheiden sich über Leuchtstreifen + Schild), Werkbank (Waffen-Werkstatt), Rolltor auf allen Kauftüren (`dressDoors`, Kasten bleibt unsichtbar als Kollision), Barrikadenbrett (`dressBoards`). Neue Hilfe `loadFitted()` in `props.ts` (auf Maß bringen, auf den Boden stellen).
- Bildertest um `meshy-*`-Ansichten ergänzt (`meshy-tor` zuerst, solange die Türen zu sind).
- Leistung: Bretter je Fenster als ein InstancedMesh (sonst +26 Zeichenaufrufe, Perf-Test > 135); Meshy-Modelle werden vor dem Spielstart geladen und ihre Texturen beim Start hochgeladen (vorher Ruckler mitten im Spiel → Echtzeit-Tests fielen um).
- Koop-Test „Mitspieler mit Ofelia ist animiert“: Host rechnet beim Prüfen selbst ein Bild weiter (Hintergrund-Tab ist gedrosselt).
- Tests: Logik 202/202, Build ok, Browser-Tests in zwei Hälften 136/137 grün; „Zu Boden …“ (perks) fiel einmal unter Volllast, allein 2× grün. „Pausenmenü Zurück/Esc“ (menu:125) wackelt auch auf `main`.

**Offen:** Die übrigen 18 Meshy-Modelle (Mystery-Box, Schlackepresse, Hochofen, Dampfkessel, Gießpfanne, Güterwagen, Sattelzug, Container, Stapler, Käfig, Laborregal, Hypercar, Server-Lounge, 4 Dioramen) lagen nur auf Timos Laptop und waren beim Abholen nicht mehr unter Downloads – bitte hochladen. Golden Shoreline in A-Pose.

---

## 10.12.2026 (abends) – Claude

**Erledigt (Optik Fabrik „Glutwerk“, Timo 10.12.: „75 % Optik, 25 % Leistung, alles kostenlos“):**
- 21 fotogescannte Poly-Haven-Modelle (CC0, 6,4 MB) in `public/assets/modelle/`; `src/engine/props.ts` (`placeProps`) lädt sie und setzt sie nach `addDressing` in `factory-map.ts` (Platzierungen in `root.userData.props`). Alle Teile heißen `deko_…`; feste Modelle bekommen eine unsichtbare Box `huelle_…` (Kollision + Navmesh, statt teurer Dreiecks-Kollision). Kistenstapel sind jetzt gescannte Militärkisten, Gullydeckel echte Kanaldeckel, Laufkran in der Gießerei.
- Renderer: ACES-Farbabbildung, Umgebungslicht aus HDR-Panorama `factory_yard` (PMREM, Stärke 0,3; Himmel bleibt der Farbverlauf), Bloom nur auf Hoch (`QualityPreset.bloom`; auf Mittel zu teuer für Intel UHD – im Software-Test 61 → 8 FPS). Lava/Lampen mit Farbwerten über 1, damit sie leuchten.
- Fehler behoben: Himmel war auf Niedrig/Mittel schwarz (Sichtweite 60/90 m < Himmelskugel 400 m) – Himmel wird jetzt immer ganz hinten gezeichnet.
- Neu: `?grafik=niedrig|mittel|hoch` erzwingt eine Stufe (für Vergleichsbilder; `FABRIK_GRAFIK` im Bildertest, Standard hoch).
- Umgebungslicht wird erst beim Spielstart geladen und ist auf „niedrig“ aus; Bloom nur im Spiel (nicht im Menü). Himmel wird nach allen festen Teilen gezeichnet (verdeckte Bildpunkte kosten nichts).
- Tests: `__game.setFigure` gibt das Speichern zurück (Tests warten darauf). Bewegungstests laufen mit `grafik=niedrig` und warten 1,5 s statt 0,5 s (Start-Ruckler beim Software-Zeichnen). **Hinweis:** `playwright.config.ts` nutzt `reuseExistingServer` – nach einem abgebrochenen Testlauf läuft oft noch ein alter `vite preview` mit altem Stand; vorher `pkill -f "vite preview"`.
- Bekannt wackelig (auch auf `main`, geprüft 11.12.): „F4 Bunny-Hopping“ misst gelegentlich 5,95 statt > 6 m/s – Echtzeitmessung, hängt an der Rechnerlast.

**Nicht gemacht / nächster Schritt:** Vorberechnetes Licht (Lightmaps aus Blender) und SSAO fehlen noch – das bringt den größten Schritt Richtung „echt“. Leistung auf Intel UHD noch nicht gemessen (nur Software-Zeichnen im Test); Bloom fällt bei zu wenig FPS mit der Auto-Stufe „niedrig“ weg. Danach: Figuren Crimson Lace / Golden Shoreline riggen, Tankstellen-Karte, sobald Timo die FBX liefert.

---

## 10.12.2026 (vormittags, 3) – Claude

**Erledigt (Paket 1.6 Zombie-Geräusche):** Timos Sound-Ordner freigegeben. `assets-quelle/sounds/aufbereiten.py` macht aus den 5 CC0-Paketen 113 OGG-Dateien (1,2 MB) in `public/assets/sounds/zombies/` – je Zombie-Art eigene Klangfamilie (Idle, Angriff, Schmerz, Tod; je ≥ 3 Varianten) mit eigener Bearbeitung (Tonhöhe, Filter, Hall, Verzerrung; Lava mit Zisch-Rauschen) – und `src/logic/zombie-sound-list.ts`.
- `src/logic/zombie-voice.ts` (Auswahl, Tonhöhe ±12 %, `VoicePool` höchstens 6 Stimmen, Wichtigkeit Tod > Angriff > Schmerz > Idle) mit Tests; `src/engine/zombie-voices.ts` spielt räumlich (PannerNode, equalpower), Idle-Stöhnen je Zombie alle 3–8 s.
- Host meldet Laute als Ereignis `zlaut` (Schmerz höchstens alle 0,6 s je Zombie) → der Gast hört sie über die Koop-Weitergabe. Altes erzeugtes Stöhnen nur noch, bis die Dateien geladen sind.
- Lizenzen in `public/assets/LIZENZEN.md` (CC0 laut Timo).

**Lizenz-Prüfung 10.12.:** Flammenwerfer-.blend („ZAHvRYN HD2“) enthält einen „Helldivers 2 Player Shader“ – Nachbau aus einem kommerziellen Spiel, darf nach Abschnitt 2 nicht ins Spiel. Werkbank „ReloadingBench.glb“: passt zu „Ammo Reloading Workbench“ von hippostance (Sketchfab, auch auf CGTrader als „Royalty Free (no AI)“) – Lizenz auf Sketchfab nicht bestätigt, bleibt draußen, bis Timo sie prüft.

**Nächster Schritt:** Timos Wünsche 10.12. 09:12/09:23 (Straßenfenster, Wiederbeleben 1,5 s, Zombie-Tempo wie CoD, Stamina, Waffenphysik/Laufgeschwindigkeit/Waffenwerte nach CoD, 4 Spieler), danach Figuren (Meshy fertig geriggt, Gangsta Girl 4, neue Zelinne/Kavrina).

---

## 10.12.2026 (vormittags, 2) – Claude

**Erledigt (Paket 4 „Perks / Serum-Automaten“):** Timos Antworten 10.12.: Automaten verteilt wie bei CoD; Aufpreis zählt nur die Perks, die man gerade hat (nach dem Zubodengehen wieder Grundpreis); Doppelschlag Schaden ×1,5 statt ×2.

- Logik `src/logic/perks.ts` (9 Perks, Preise, Wirkungen, `perkAction`, Bitfeld fürs Netz) mit Tests. `WeaponState.setBuffs` (Schaden, Feuerrate, Nachladen), `takeWeapon(..., max)` für Packesel.
- Wirkungen: Stahlhaut 250 Leben (Regeneration skaliert mit), Flinkhand Nachladen ×0,5, Doppelschlag Feuerrate ×1,33 und Schaden ×1,5, Wiederkehr (allein: +1 Selbst-Aufstehen je Kauf, nach 3 Käufen ist der Automat weg; Koop: Wiederbeleben in 1,5 s), Ausdauer Tempo ×1,07 (es gibt keine Sprint-Ausdauer im Spiel, daher nur das Tempo), Packesel dritte Waffe, Kopfjäger Kopfschaden ×1,25 und Controller-Zielhilfe zum Kopf, Elementarschuss 5 % zufällige Munitionsart, Faustschlag Nahkampf ×3 und wegschleudern (2,5 m auf dem Navmesh).
- Graybox: Wiederkehr, Stahlhaut, Ausdauer, Faustschlag an der Straße; Flinkhand, Doppelschlag im linken Haus; Packesel, Kopfjäger, Elementarschuss im rechten Haus (Marker `station_perk_<id>`).
- Zu Boden: alle Perks weg, mit Packesel auch die dritte Waffe. HUD: Perk-Symbole über den Punkten.
- Netz: Schnappschuss mit drei Waffen und Perk-Bitfeld; der Gast wendet Perks lokal an (Tempo, höchstes Leben, Anzeige).

**Grenzen:** Automaten ohne Kollision (Platzhalter); kein eigener Trink-Ton/-Animation.

**Figur „Mira“ (10.12.):** Timos Meshy-Fertigmodell neu geriggt (Ablauf in `assets-quelle/figuren/README.md`), in der Figurenwahl. Neue Meshy-Figuren vom 10.12.: Crimson Lace, Golden Shoreline (stehend) als Nächstes; Scarlet Elegance kniet (braucht stehende Neufassung); Export von Timo abgelehnt; Midnight Allure, Midnight Portrait, Poolside Confidence und Reclining Portrait werden wegen Nacktheit/sexueller Pose nicht eingebaut (AGENTS.md Abschnitt 2). Werkzeuge: `npx gltfpack`, `@gltf-transform/cli`, `pip install bpy==5.3.0` (von Timo freigegeben).

**Fabrik-Karte „Glutwerk“ (10.12., T: Fabrik, mittel 5–7 Bereiche, freie Modelle + eigene Formen, ohne Strom-Schalter, Siedlung ersetzen):**
- `src/engine/factory-map.ts`: Werkhof (Start, Zone `hof`, 0) → Lagerhalle 750 → Verwaltung 1000 / Gießerei 1250 (Hochofen, 3 Lava, Schlackepresse) → Kesselhaus 1500; Werkhof → Verladebahnhof 1000. Baumstruktur (kein Rundweg), weil eine Tür nur eine Zone öffnet; Rundweg später mit Türen für zwei Zonen.
- 14 Fenster/Barrikaden mit 15 Spawns, 4 Kisten, 6 Wandkäufe, 13 Stationen (alle Perks verteilt), 3 Gullys, 4 Starts.
- Texturen Poly Haven CC0 (512 px, 1,3 MB). Feste und Deko-Teile werden je Material zusammengefasst (`mergeStatic`) → wenige Zeichenaufrufe. Dächer ohne Schatten, Halbkugellicht als Grundlicht, 3 Lava-Lichter; die Sonne (Schatten) folgt der Kamera.
- Startzone jeder Karte = Zone mit Kosten 0 (vorher fest `strasse`).
- Die Siedlung bleibt nur für die alten Browser-Tests (`?karte=siedlung`); neue Tests `tests/e2e/fabrik.spec.ts` (Marker, Wege von jedem Spawn, Runde 1). Bilder: `FABRIK_BILDER=1 npx playwright test fabrik` → /tmp/fabrik-*.png.
- Offen: echte 3D-Modelle statt Kisten-Formen (Timo baut nach Liste), Leistung auf Intel UHD messen, Rundweg Bahnhof↔Gießerei.

**BO7-Handhabung je Waffe (10.12., T: „codmunity hat pro Waffe alles aufgeführt“):** codmunity.gg/de/weapon/bo7/… (Basiswaffe; Werte sind Mehrspieler/Warzone, teils ältere Stände; bei Sokol 545, Shadow SK, Warden 308, Akita widersprechen die Patch-Notizen der Tabelle – Tabelle übernommen). Feld `handling` (Zielzeit, Sprint-zu-Schuss, Gehen/Sprinten in m/s) hat Vorrang vor der Klasse; Feuerrate, Magazin, Nachladen ebenfalls übernommen. Zuordnung: Wachhund = 1911 Pistol, Hornisse = Velox 5.7 (nur Handhabung, Feuerart Auto bleibt), Wespe = Ryden 45K, Funke = Razor 9mm, Brummer = Dravec 45, Ackermann = M15 Mod 0, Hammerschlag = KRS-7.62, Feldkarabiner = Warden 308, Mähdrescher = Akita, Pumpe = M10 Breacher (Nachladen 6,81 s fürs ganze Rohr), Kettensäge = Mammoth, Sturmglocke = Sokol 545 (102 Schuss), Langer Atem = Hawker HX, Habicht = Shadow SK. Ohne Vorbild (Klasse bzw. alt): Bulle .44, Zwilling, Spezial, Wunder. Schaden unverändert (codmunity zeigt keinen).

**Koop bis 4 Spieler (10.12., T: „mit 4 Leuten wie bei CoD“; Antworten: per Code bis 3 Gäste, auch während des Spiels; mehr Zombies je Spieler; nur Namen, keine Farben; Ende erst, wenn alle liegen):**
- `NetSession` (net.ts): Host führt bis zu 3 Gäste (Stern über den Host), Plätze 1–3; `send` an alle, `sendTo(i)`, Rückrufe mit Platz. Vierter Beitritt → „Raum ist voll“. Gast erfährt seinen Platz (PeerJS: Text `platz:N`, lokal: `willkommen` mit index).
- Lobby beim Host: Code + „Spiel starten (N Spieler)“ (`#lobby-start`), auch allein startbar; Raum bleibt offen. Später Beitretende schauen bis zur nächsten Runde zu (`makeSpectator`, Zustand `tot` → `respawn`).
- Schnappschuss: `points` je Platz (Länge u8), `idx` je Spieler. Gast legt Mitspieler-Slots aus dem Schnappschuss an/entfernt sie (`syncGuestSlots`) und zeigt alle Figuren.
- Zombies ×1 / 1,5 / 2 / 2,5 für 1–4 Spieler (`playerFactor`), gleichzeitig höchstens 24. Waffenkiste: 4 Angebote nebeneinander. 4 Startpunkte. Namensschild „Spieler N“ über jeder Mitspieler-Figur (durch Wände sichtbar).
- Geld-Anfrage geht an den nächsten stehenden Mitspieler; das Geld bekommt immer der Anfragende.
- Schüsse aller Spieler werden an alle Gäste weitergereicht (eigene verwirft der Gast).
- Nicht getestet: echtes Internet-Koop (PeerJS-Vermittler in der Testumgebung gesperrt); getestet mit 4 Tabs über BroadcastChannel. Leistung zu viert auf schwacher Hardware nicht gemessen.

**Waffen realistisch abgeleitet (10.12., T: „wie im realen Leben, Scharfschütze stärker als Pistole, höhere Entfernung“; Antworten: nach Realität + BO6-Verhältnissen, Zielkurve anpassen, Scharf ohne Abfall / Schrot stark abfallend):**
- Ankerpunkt Sturmgewehr = XM4 (59 / Kopf ×4,65, belegt). Alle anderen **geschätzt** nach Kaliber und Rolle: Kopf ×4 (Pistole, MP, LMG), ×4,65 (Gewehre), ×5 (Scharfschütze), ×2 je Schrotkugel.
- Körperschaden: Pistole 40, Hornisse 35, Bulle .44 60; Wespe 45, Funke 40, Brummer 50; Ackermann 59, Hammerschlag (7,62 mm) 100, Feldkarabiner 95; Kettensäge (7,62 mm LMG) 90, Sturmglocke 75; Pumpe 8×45, Zwilling 10×40, Mähdrescher 8×35; Langer Atem 400 (Kopf 2000 = ein Kopfschuss bis Runde 15+), Habicht 200.
- Neue Zielkurve je Klasse (`KILL_TARGETS`): Pistole schwach (Runde 15: 10–13 Kopfschüsse), MP 8–11, Gewehr 4–7, LMG 5–6, Schrot 3–4, Scharfschütze 1–2.
- Reichweite: Pistole voll bis 12 m (min 50 % ab 30 m), MP 18/40 m, Gewehr und LMG voll bis 40 m (min 75/80 % ab 80 m), Schrot voll bis 6 m und ab 18 m nur 10 %, Scharfschütze ohne Abfall.
- Handhabung geschätzt: Schrot 220 ms Zielen / 150 ms Sprint-zu-Schuss; Scharfschütze 420 / 250 ms, Tempo ×0,92 / ×0,94.
- Spezial- und Wunderwaffen unverändert.

**CoD-Vorlage Black Ops 6 (10.12., T: „alles nach CoD-Vorlage“; Antworten: BO6/7, Kopf je Waffe, Bewegung/Sprung/Zielen/Leben, ohne Quelle bisherigen Wert lassen):**
- Seltenheit ×1 / 1,5 / 2 / 3 / 4 und Schlackepresse ×2 je Stufe (1/2/4/8) wie BO6 Zombies (game8: Rarity vs Pack-a-Punch) → höchstens ×32.
- Kopf je Waffe (`headMul`): bisher nur das Sturmgewehr (XM4: Crit ×4,65, BO6-Zombies-Patch Season 1); Körperschaden auf 59 gesenkt, damit der Kopfschaden etwa gleich bleibt. Alle anderen Waffen: ×2,5, weil keine Crit-Werte gefunden wurden.
- Werte: Wespe = C9 (732/min, 30, 2,8 s), Sturmgewehr = XM4 (800/min, 30, 2,86 s), Mähdrescher = Maelstrom (300/min, 10, 3,13 s), Schrotflinte = Marine SP (63/min).
- Bewegung: Grundwerte 5,0 / 6,6 m/s, geduckt 2,8 (C9); Sturmgewehr 4,9 / 6,5; LMG 4,5 / 6,0 (`src/logic/handling.ts`). Zielzeit Pistole 110, MP 210, Sturmgewehr 260, LMG 310 ms (Streuung und Sichtfeld laufen mit); Sprint-zu-Schuss MP 130, Sturmgewehr 180 ms.
- Ohne Quelle unverändert: Sprung, Schwerkraft, Rutschen, Leben (100) und Heilung, Zombie-Leben (BO1-Kurve; für BO6 keine verlässliche Formel gefunden), Werte der übrigen Waffen, Zielen/Sprint-zu-Schuss für Schrot, Scharfschütze, Spezial, Wunder.
- Sprint-zu-Schuss wirkt beim Gast nur lokal; der Host kennt den Sprint des Gastes nicht (kleine Lücke).
- Gemini-Review PR #19 berechtigt: `.pyc` war eingecheckt → entfernt, `__pycache__/` und `*.pyc` in `.gitignore`. PR #21: Review wegen Gemini-Kontingent (HTTP 429/503) ausgefallen. PR #20 geschlossen (in #21 enthalten).

**Feinschliff CoD (10.12., T 09.12./10.12.):**
- Wiederbeleben 1,5 s, mit Wiederkehr 0,75 s (`DOWN.reviveSec`, `PERK_EFFECT.reviveSec`).
- Zombie-Gangart gemischt wie CoD (`speedShares`): Runde 1–3 alle gehen, 4–7 zunehmend joggen (25→70 %), ab 8 sprinten 20 % (+5 % je Runde, höchstens 70 %). Tempo 1,6 / 3,0 / 4,4 m/s – Sprinter bleiben unter dem Gehtempo des Spielers (4,5).
- Ausdauer (`src/logic/stamina.ts`): 4 s Sprint, nach 0,5 s Pause in 2 s voll, leer erst ab 30 % wieder; Perk Ausdauer verdoppelt. Gelber Balken unten links, nur sichtbar, wenn nicht voll.
- Rückstoß (`src/logic/recoil.ts`) je Waffenklasse, beim Zielen ×0,6, 70 % stellt sich zurück; nur beim Spieler mit der Kamera.
- 4 Heckenfenster zur Straße (Graybox, `barrikade_strasse_1–4`) mit Spawns davor, ab Runde 1 nutzbar. Fenster-Zuordnung beim Spawn prüft jetzt die Außenseite (`isOutside`); Hunde kommen nur von Spawns, die vor keinem Fenster liegen.
- Waffen: Wespe (MP5K) 100 Schaden wie CoD-MP5K (BO1 100→50); Funke 90, Brummer 120/600, Hornisse 85; MP-Streuung kleiner, MP-Reichweite voll bis 18 m (min 60 % ab 40 m). Mähdrescher 40×8, Lava-Werfer 90 Schaden, Kegel 9 m/24°. Nur die MP5K-Werte sind mit einer Quelle belegt, der Rest ist daran angelehnt. Kopf bleibt ×2,5 (Design), CoD-MPs hätten ×4.
- Schlackepresse rüstet sofort auf, die Waffe bleibt in der Hand (T 10.12.: „direkt fertig“).
- Offen: Laufgeschwindigkeit des Spielers unverändert (4,5 / 7 m/s) – keine gesicherte CoD-Quelle in m/s gefunden; 4-Spieler-Koop; Figuren.

**Waffenkiste mehr Zufall (10.12., T: „oft nur 3 gleiche Waffen“):** Ursache war das Ziehen nach Stufen (Stufe 1 = 40 %, aber ohne Pistole nur 3 Waffen). Jetzt wie CoD: alle normalen Kisten-Waffen gleich wahrscheinlich, Wunderwaffen zusammen 4 % (`WONDER_CHANCE`), keine Wiederholungssperre (T: reiner Zufall). Seltenheit gestreuter: 30/30/22/13/5 % statt 45/30/17/7/1. Die Dreh-Animation zeigt nur noch echte Kisten-Waffen (`BOX_WEAPONS`).

**Gemini-Review PR #18:** berechtigt und behoben: `aufbereiten.py` schreibt die TS-Liste ausdrücklich als UTF-8, prüft die Aufrufargumente und überspringt unerwartete ffmpeg-Zeilen. Unberechtigt: „TypeScript-Dateien fehlen“ – `zombie-voice.ts`, `zombie-voices.ts`, `zombie-sound-list.ts` und `tests/logic/zombie-voice.test.ts` sind in `main` (der Diff war für das Review wegen der 113 OGG-Dateien gekürzt).

**Gemini-Review PR #17:** unberechtigt: „Waffenvergleich per Referenz beim Gast schlägt bei jedem Schnappschuss fehl“ – `applySnapshot` verwendet die vorhandenen `WeaponState`-Objekte weiter, die Referenz bleibt gleich.

**Gemini-Review PR #15:** berechtigt und behoben: Faustschlag schleudert nie durch Wände (Strahl gegen die Welt begrenzt die Weite); der Gast wendet Perks nur bei Änderung der Perks oder Waffen neu an. Unberechtigt: `isSolo` aus der Zahl verbundener Spieler – gewollt, wer allein spielt (auch wenn der Mitspieler gegangen ist), bekommt die Allein-Regeln wie bei CoD; `soloRevivesBought` im Netz – gilt nur allein, dann gibt es keinen Gast; HUD-Perkliste je Bild – höchstens 9 kleine Objekte, das DOM wird nur bei Änderung angefasst; Puffergröße – der Schreibkopf wächst mit (Test mit 3 Waffen und Perks in `net-protocol.test.ts`).

**Gemini-Review PR #16:** behoben: Boss wird vom Faustschlag nicht verlangsamt; senkrechter Schlag nutzt die Blickrichtung; Gast vergleicht Waffen ohne neue Zeichenketten je Schnappschuss. Hinweis: Der Rauchtest beim Veröffentlichen (`menu.spec.ts` Prüfschwerpunkt 4) schlug einmal zeitbedingt fehl und lief beim Neustart durch.

**Nächster Schritt:** Paket 5 Meshy-Figur (braucht die Datei `119879_png_Meshy_7.glb` von Timo), Paket 6 Gangsta-Girl, Zombie-Geräusche.

---

## 10.12.2026 (vormittags) – Claude

**Erledigt (Paket 3 „Koop und Tod“):** Timos Antworten 10.12.: Zubodengehen kostet 5 % der Punkte; Schlachtermesser geht beim Ausbluten verloren; Geld teilen als **Anfrage** – reichen beim Kauf die Punkte nicht, fragt man mit G (Controller RB) den Mitspieler, der mit G genau den Fehlbetrag gibt (statt „500 je Druck“ aus dem Design).

- Logik `src/logic/down.ts` (`DownState`: am Boden, Ausbluten 45 s, Wiederbeleben 3 s E halten – Uhr steht dabei, Selbst-Aufstehen allein einmal nach 5 s; `allDown` für das Spielende; `respawnWeapons`; `MoneyRequests` mit 15 s Gültigkeit) mit Tests.
- `Player.downed`: Leben 0, kriecht mit 30 % Tempo, kein Springen/Ducken/Sprinten, Augenhöhe 0,45 m, kein Schaden, keine Regeneration; `dead` erst nach dem Ausbluten.
- Am Boden nur Pistole (eigene Wachhund P8 oder geliehen) und Messer, kein Kaufen; Zombies ignorieren Liegende. Wiederbeleben-Symbol (durch Wände, wird beim Ausbluten rot) über dem liegenden Mitspieler.
- Ausgeblutet: Zuschauer bis zur nächsten Runde, dann am Start mit neuer Pistole, Weste (mit Abnutzung) und Wunderwaffe (mit Aufrüstung/Seltenheit/Munitionsart).
- Neue Taste „Geld anfragen/geben“ (G / RB), frei belegbar. Netz: Schnappschuss mit Lebenszustand, Restzeit, Wiederbelebung; Ereignisse `amBoden`, `wiederbelebt`, `ausgeblutet`, `geldanfrage`, `geld`.
- Perks verlieren beim Zubodengehen kommt mit Paket 4 (dort `onDowned` ergänzen). Perk „Wiederkehr“: `DownState.selfRevives` erhöhen, Wiederbeleben mit `reviveSec` 1,5.

**Grenzen/ungetestet:** Liegende Figuren werden als „geduckt“ gezeigt (keine Liege-Animation). Echter Koop über PeerJS nicht getestet (Server aus der Testumgebung nicht erreichbar); Wiederbeleben/Geld-Anfrage mit einer zweiten Figur im selben Spiel getestet.

**Gemini-Review PR #13:** berechtigt und behoben: Wiederbeleben-Symbol wird beim Verlassen des Mitspielers entfernt und freigegeben. Unberechtigt: „`EYE_DOWN` unbenutzt“ – steht in beiden `targetEye`-Zeilen von `player.ts`; „leere Spielerliste lässt die Zombies abstürzen“ – `ZombieSystem.update` bekommt beim Gast immer `[]`, `nearestPlayer` liefert dann `null`; „`allDown` bei leerer Liste wahr“ – liefert ausdrücklich `false` (Test); „am Boden laufen Schießen/Nachladen weiter“ – gewollt, Pistole am Boden [Design 3]; Canvas im Code – das Spiel läuft nur im Browser; `money.clear()` – höchstens 2 Spieler (AGENTS.md).

**Nächster Schritt:** Paket 4 Perks.

---

## 10.12.2026 (morgens) – Claude

**Erledigt (Paket 2B „Stationen“, alles in einer Version):** Timos Antworten 10.12.: 2B in einer Version; Spezialwaffen belegen einen der zwei Waffenplätze; Westen schützen gegen alles außer Lava.

- Logik: `src/logic/arsenal.ts` (Schlackepresse 3.000/8.000/15.000, Wirkung je Stufe, Fantasienamen Glüh-/Schlacke-/Magma-; Seltenheit Grau→Orange ×1–2,5 inkl. Kisten-Gewichte; Munitionsarten Brand/Frost/Blitz/Explosiv/Verwirrung, 5.000, 15 %, 3 s Abklingzeit; Stations-Preise), `src/logic/vest.ts` (3 Stufen, anteiliges Abfangen, Abnutzung, Füllung 10/Punkt). `WeaponState` rechnet wirksame Werte aus Grundwerten × Aufrüstung × Seltenheit (`stats`), Grundwerte in `base`.
- 5 Stations-Waffen (Flammenwerfer, Nagelpistole, Sprengbolzen-Armbrust, Granatwerfer, Schienenkanone), nie in der Kiste; neue Feuerarten `haftbolzen` (zündet nach 1 s), `bogen` (Granate mit Schwerkraft, Einschlag nach Flugzeit), `schiene` (0,6 s aufladen, durchschlägt alle Zombies).
- Stationen auf der Graybox: Westen an der Straße (Ostende), Spezialwaffen + Werkstatt im linken Haus, Schlackepresse im rechten Haus. An Spezial/Westen/Werkstatt blättert die Wechseltaste (Q/Y) durch die Angebote; gekauft wird mit E halten.
- Schlackepresse: Waffe 5 s drin (nicht benutzbar, `inPress`), dann 20 s abholbar, sonst weg (letzte Waffe → Wachhund P8).
- Kisten-Waffen mit zufälliger Seltenheit; HUD: Waffenname in Seltenheitsfarbe, Aufrüst-Name, Munitionsart; Westenleiste mit Stufe I/II/III.
- Verwirrte Zombies laufen zum nächsten Zombie und schlagen ihn (20 % LP je Schlag, Kill zählt für den Schützen).
- Netz: Schnappschuss je Waffe ein Zusatz-Byte (Stufe, Seltenheit, Presse) + Munitionsart, dazu Westenstufe/-haltbarkeit; Ereignis `presse`.

**Grenzen/ungetestet:** Stationen haben keine Kollision (Platzhalter); verwirrte Zombies haben noch kein eigenes Aussehen; Koop mit Stationen nur über Logik/Schnappschuss-Test geprüft.

**Gemini-Review PR #11:** berechtigt und behoben: Granaten-Bogen mit gröberen Abschnitten (1/15 s, höchstens 3 s → höchstens 45 Strahlen je Abschuss statt 120), Schwerkraft als Konstante. Unberechtigt: „Schienen-Schüsse stapeln“ – Feuerrate 50/min (1,2 s) ist länger als die Ladezeit 0,6 s; „Waffe in der Presse schießt weiter“ – `WeaponState.tryFire` prüft `inPress` (Test in `weapons.test.ts`); Neuanlagen von Vektoren je Schuss (nicht je Bild) sind unkritisch; Aufteilen der `Game`-Klasse ist ein Umbau, den AGENTS.md ohne Rückfrage nicht vorsieht.

**Nächster Schritt:** Paket 3 Koop und Tod.

---

## 10.12.2026 (früh) – Claude

**Erledigt (Paket 2A „HUD und Kaufen“, Teil 1):** Timos Antworten 10.12.: Paket 2 in zwei Versionen (2A/2B); Aufrüsten × Seltenheit bleibt multiplikativ wie im Design (bis ×10); Kaufstellen verteilt wie bei CoD; Kaufen mit „E kurz halten“ (0,3 s).

- Neues Logikmodul `src/logic/shop.ts` (Preise, Munitionskiste, Wandkauf, Schlachtermesser, `HoldBuy`) mit Tests.
- Karte: neue Marker `wandkauf_<gegenstand>`, `munitionskiste_*`, `station_<art>` (für 2B) in `map-markers.ts`. Graybox: Munitionskiste + Feldkarabiner/Bulle .44 an der Straße, Wespe/Pumpe im linken Haus, Ackermann/Schlachtermesser im rechten Haus.
- `src/engine/shop-view.ts`: Kreidezeichnungen (Canvas-Textur) und Munitionskiste.
- Waffenkiste: Angebot 20 s; je Spieler eigene Ziehung (Koop gleichzeitig, Modelle nebeneinander), Umzug nur, wenn der andere nicht zieht.
- HUD unten links: Runde, Punkte, Lebensleiste, Westenleiste (erscheint erst mit Westen in 2B); Mitspieler mit Punkten und Lebensbalken; Kaufhinweis grau bei zu wenig Punkten, Halte-Balken.
- `WeaponState.upgrade` (0) als Vorbereitung für die Schlackepresse.

**Gemini-Review PR #8:** berechtigt und behoben (PR „paket2a-review“): Während die Kiste dreht oder umzieht, löst E nichts dahinter aus (Tür/Barrikade); Waffenmodelle über der Kiste werden je Spieler einmal gebaut und nur umgeschaltet statt alle 0,15 s neu gebaut; Kaufziel je Bild zwischengespeichert. Unberechtigt: „Gast hält doppelt / kauft lokal“ – `update()` springt beim Gast sofort in `updateGuest()`, `updateInteraction` läuft dort nie, Käufe rechnet nur der Host; die kleinen Felder in `mates()` je Bild sind vernachlässigbar.

**Gemini-Review PR #9:** berechtigt und behoben: An der Kiste fängt die Kiste die Taste immer ab (auch bei zu wenig Punkten – vorher konnte eine Tür dahinter gekauft werden). Unberechtigt: „feste 2 Kistenmodell-Listen“ – höchstens 2 Spieler laut AGENTS.md, Liste jetzt aus `boxStates` abgeleitet; „Modelle nie freigegeben“ – das Spiel hat kein `destroy()`, die Kiste lebt so lange wie die Seite (höchstens 22 kleine Modelle je Spieler).

**Nächster Schritt:** Paket 2B (Spezialwaffen-Station, Westen, Schlackepresse, Waffen-Werkstatt mit Munitionsarten und Seltenheit; Kisten-Waffen mit zufälliger Seltenheit).

**Offen/ungetestet:** Gleichzeitige Kistenziehung im echten Koop nur über die Logik geprüft (kein Koop-Browsertest, PeerJS-Server aus der Testumgebung nicht erreichbar).

---

## 09.12.2026 (Nacht) – Claude

**Erledigt (Paket 1 „Fehler und Kampf“ aus `docs/superpowers/specs/2026-12-08-zombie-ausbau-design.md`, ohne 1.6 Geräusche):**

- F1 Kopfschüsse: Nachgestellt mit laufendem/angreifendem Zombie – ein Strahl auf die Kopfmitte trifft immer den Kopf. Ursache waren die Werte (Wespe, Hornisse, Funke brauchten rechnerisch 3–4 Kopfschüsse in Runde 1). Neue Werte + Absicherung: Trifft ein Strahl Arm und Kopf desselben Zombies, zählt der Kopf.
- Trefferzonen Kopf ×2,5 / Brust ×1,2 / Bauch ×1,0 / Arm ×0,6 / Bein ×0,5 (Rumpf nach Trefferhöhe geteilt). Weste schützt Brust und Bauch.
- Alle 22 Waffen neu nach Zielkurve (`KILL_TARGETS` in `src/logic/weapons.ts`, Test `tests/logic/weapon-curve.test.ts`); Reichweiten-Abfall je Klasse; Wachhund P8 mit unendlicher Reserve (∞, im Netz als 0xFFFF).
- F2 Drops mit Lichtsäule, lauterem Ton, großer Meldung; Feuerregen mit fallender Glut + Flammen, Zombies verbrennen in ≈ 1 s.
- F3 Schwerkraft-Kanone: Ursache 1,5 s Schusspause (40/min) → 100/min.
- F4 Bunny-Hopping: Leertaste halten springt nach jeder Landung, Schwung bleibt, nie über Sprinttempo.
- Nahkampf: Ausfallschritt, Treffer-Ereignis (Ton, Marker beim Gast). Hunde 5,5 m/s, Biss 15, alle 1,0 s.
- AGENTS.md: alte Regeln wiederhergestellt + Rückfrage-Regel (PR #5), doppelte `deploys.yml` entfernt.

**Gemini-Review PR #6:** berechtigt und behoben (PR „paket1-review“): Strahl-Zielliste nur einmal je Bild statt je Kugel, Hilfsvektor statt `clone()`, verrutschter Kommentar in `audio.ts`. Unberechtigt: „doppelter Ausfallschritt beim Host“ – der zweite Schritt steht in `updateGuest`, das nur beim Gast läuft; „Feuerregen tötet nicht mehr“ – die Zombies brennen über `zombies.burn(...)` (Browser-Test in `drops.spec.ts`).

**Halb fertig:** 1.6 Zombie-Geräusche (wartet auf Timos Sound-Ordner `G:\Eigener shooter, dateien`; Laptop + Desktop-App nötig). Schlachtermesser an der Wand kommt mit Paket 2 (Wandkäufe).

**Nächster Schritt:** Timo testet Paket 1; danach Paket 2 (HUD und Kaufen).

**Offene Fragen an Timo:** Fühlen sich die Waffen jetzt unterschiedlich genug an? Passt das Hunde-Tempo?

---

## 06.12.2026 (Mittag) – Claude

**Erledigt:** Automatischer Ablauf eingerichtet. Ab jetzt arbeiten Claude und Gemini nur noch über Pull Requests
(siehe `AGENTS.md`, Abschnitt 5 und 6): Tests + Gemini-Review + automatisches Zusammenführen und Veröffentlichen.

**Erledigt (Timo):** `GEMINI_API_KEY` ist als Repository-Secret hinterlegt.

---

## 06.12.2026 – Claude

**Erledigt:** Regeln für mehrere KIs angelegt (`AGENTS.md`, `GEMINI.md`, diese Datei).

**Stand des Spiels:** Zombie-Modus Stufe 1 + 2a fertig, 22 Waffen, Figurenwahl, Ego-/Schulteransicht (Taste T),
Nyxpaw und Ofelia geriggt mit Animationen und Brust-/Po-Federphysik.
Tests: 127 Logik-Tests, 101 Browser-Tests grün. Spielen: https://tweyand99-oss.github.io/shooter-spiel/

**Nächste Schritte (in dieser Reihenfolge):**

1. Timos Fehlerliste aus dem Gesamttest abarbeiten (Liste folgt von Timo).
2. Outfits umschalten (z. B. Bikini, Skimaske/Sturmhaube, Weste) im Figurenmenü – nur möglich, wenn die Kleidung im Modell ein eigenes Teil ist. Zuerst die GLB-Dateien prüfen.
3. Tattoo-Auswahl (Tattoos auf die Haut der Figur legen). Tattoo-Bilder brauchen eine freie Lizenz.
4. Danach: Stufe 2b/2c oder Figuren-Rest (hockende Figuren aufrichten, Skimaske, Haar-Physik).

**Halb fertig:** nichts.

**Offene Fragen an Timo:** keine.
