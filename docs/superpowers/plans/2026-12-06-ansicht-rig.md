# Umschaltbare Ansicht + Rig/Animation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ego/Schulter-Ansicht umschaltbar; Nyxpaw, Ofelia (und wenn möglich Skimaske) mit Skelett, CC0-Animationen und Brust-/Po-Federphysik – lokal und beim Koop-Mitspieler.

**Architecture:** Reine Logik (Kamera-Versatz, Animationszustand, Feder) in `src/logic/` mit Vitest. Riggen offline mit Blender 5.3 als Python-Modul (`bpy`): Skelett mit UAL-Knochennamen an Hand-Landmarken, Automatic Weights, UAL-Animationen per Kopier-Constraints auf das Figuren-Skelett übertragen und gebacken, Export als GLB mit Animationen. Im Spiel `AnimationMixer` je Figur, gesteuert aus dem Spielerzustand.

**Tech Stack:** TypeScript, Three.js 0.187, Vite, Vitest, Playwright, Blender 5.3 (`pip install bpy==5.3.0 --break-system-packages`), gltf-transform.

**Spec:** `docs/superpowers/specs/2026-12-06-ansicht-rig-design.md`

## Global Constraints

- Taste **T**, Controller **Knopf 8 (Back/Select)** für Ansicht; frei belegbar; Wahl gespeichert in Settings.
- Trefferlogik unverändert (Host entscheidet; Gast nur Bewegung/Blick).
- Figuren scharf: Texturen nicht unter dem heutigen Stand verkleinern; Nahaufnahme-Vergleich nach dem Riggen.
- Animationsquelle: Quaternius Universal Animation Library (Standard), **CC0** – Spiegel `github.com/J-Ponzo/gltf-universal-animation-library`, liegt unter `/home/claude/fremd/ual` (fremde Dateien: nur lesen, Skripte liegen im Repo). In `public/assets/LIZENZEN.md` eintragen.
- Genutzte Clips: `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Crouch_Idle_Loop`, `Crouch_Fwd_Loop`, `Jump_Start`, `Jump_Loop`, `Jump_Land`, `Pistol_Idle_Loop`, `Pistol_Aim_Neutral`, `Pistol_Shoot`, `Pistol_Reload`, `Death01`.
- FPS auf „Auto“ ≥ 50 (perf-Test grün).
- Nicht-Ziele: hockende/kniende Figuren, Girl-3-Logos.

## Review Focus

1. Schulterkamera an Wand/Ecke/geduckt: Kamera darf nie in Wänden oder unter dem Boden stecken → Test in Task 2 (Kollision verkürzt Abstand, Mindestabstand 0,3 m) und e2e in Task 3.
2. Schuss in Schulteransicht auf nahes Ziel (Parallaxe): Kugel geht dorthin, wo das Fadenkreuz zeigt → e2e in Task 3.
3. Figur ohne Rig (Standard, hockende) in Schulteransicht: wird angezeigt wie bisher, nichts stürzt ab → e2e in Task 3.
4. Umschalten während Zielen/Nachladen/tot: kein hängender FOV-Zustand, Ego-Waffe korrekt ein/aus → e2e in Task 3.
5. Feder explodiert bei kleinem/großem dt (Bildruckler, Tab im Hintergrund) → Test in Task 6 (dt wird auf 1/30 s begrenzt, Auslenkung begrenzt).

---

### Task 1: Aktion „ansicht“ + Einstellung

**Files:** Modify `src/logic/input-map.ts`, `src/logic/settings.ts`, `src/ui/settings-menu.ts`; Test `tests/logic/input-map.test.ts`, `tests/logic/settings.test.ts`

**Interfaces – Produces:** Aktion `'ansicht'` in `ACTIONS` (Tastatur `KeyT`, Gamepad `8`); `Settings.ansicht: 'ego' | 'schulter'` (Standard `'ego'`); alte gespeicherte Einstellungen ohne Feld → `'ego'`, alte Belegungen ohne `ansicht` bekommen die Standardbelegung ergänzt.

- [ ] Tests: `DEFAULT_BINDINGS.keyboard.ansicht === 'KeyT'`, `gamepad.ansicht === 8`, keine Doppelbelegung; Laden von `{figur:'ofelia'}` ergibt `ansicht:'ego'`; ungültiger Wert `'xyz'` → `'ego'`; Belegung ohne `ansicht` → ergänzt.
- [ ] Laufen lassen (`npx vitest run tests/logic`) → FAIL.
- [ ] Umsetzen; Einstellungsmenü: Auswahl „Ansicht: Ego / Schulter“ + Belegungszeile „Ansicht wechseln“.
- [ ] Tests grün; Commit `feat: Aktion und Einstellung für Ansicht`.

### Task 2: Schulterkamera-Rechnung

**Files:** Create `src/logic/third-person.ts`; Test `tests/logic/third-person.test.ts`

**Interfaces – Produces:**
- `SHOULDER = { back: 2.2, right: 0.55, up: 0.25, min: 0.3, crouchBack: 1.7 }`
- `shoulderOffset(yaw: number, pitch: number, crouched: boolean): Vec3` – Versatz vom Auge zur Wunschposition (hinten entgegen der Blickrichtung inkl. pitch, rechts senkrecht zu yaw, oben).
- `clampCameraDistance(wanted: number, hitDist: number | null): number` – `hitDist` = Abstand bis zur ersten Wand auf dem Weg Auge→Kamera; Ergebnis `min(wanted, hitDist − 0.2)`, nie unter `SHOULDER.min`.

- [ ] Tests: yaw 0/pitch 0 → Versatz z ≈ +2,2, x ≈ +0,55, y ≈ +0,25; yaw π/2 dreht mit; geduckt → Länge des Rückwärtsanteils 1,7; `clampCameraDistance(2.2, null) === 2.2`, `(2.2, 1.0) ≈ 0.8`, `(2.2, 0.1) === 0.3`.
- [ ] FAIL → umsetzen → PASS; Commit `feat: Schulterkamera-Rechnung`.

### Task 3: Ansicht im Spiel

**Files:** Modify `src/engine/game.ts` (`updateView`, Schuss-Ursprung ~Z. 620–660, Avatare), `src/engine/weapon-view.ts`, `src/main.ts`; Test `tests/e2e/ansicht.spec.ts`

**Interfaces – Consumes:** Task 1/2. **Produces:** `Game.viewMode: 'ego' | 'schulter'`, `Game.toggleView(): void`; lokale Figur `Game.localAvatar` (gleiche Ladefunktion wie `setAvatarFigure`, auch hockende Figuren als starres Modell); `WeaponView.setFirstPersonVisible(on: boolean)`.

- Schulter: Kamera = Auge + Versatz, Abstand per `THREE.Raycaster` gegen `worldMeshes` geklemmt; lokale Figur sichtbar; Ego-Waffe aus.
- Zielen in Schulter: Strahl aus der Kamera durch Bildmitte → Zielpunkt (erster Treffer Welt/Zombie, sonst 100 m); Schuss weiter vom Auge, Richtung Auge→Zielpunkt. Ego unverändert.
- Zielen (rechte Maustaste) in Schulter: Kamera-Rückabstand × 0,6 statt FOV-Wechsel allein.
- Umschalten per `pressed('ansicht')`, speichert Settings.
- [ ] e2e-Tests (vorhandene Helfer in `tests/e2e/helpers.ts` nutzen): Taste T schaltet `viewMode` und zurück, Wert nach Neuladen erhalten; Schulter + Spieler direkt an Wand → Kamera-Abstand zum Auge < 1,0 und Kamera nicht hinter der Wand (Strahl Auge→Kamera trifft nichts); Zombie 3 m vor dem Spieler, Fadenkreuz drauf, Schuss in Schulter → Treffer; Figur „standard“ und „kavrina“ in Schulter → kein Fehler, Figur sichtbar; Umschalten während Nachladen und Zielen → nach Loslassen FOV 75.
- [ ] FAIL → umsetzen → PASS; alle bisherigen e2e grün; Commit `feat: umschaltbare Schulteransicht`.

### Task 4: Rig-Werkzeug (Blender)

**Files:** Create `assets-quelle/figuren/riggen.py`, `assets-quelle/figuren/landmarken/<id>.json`, `assets-quelle/figuren/rig-pruefen.py`; Ausgabe `public/assets/figuren/<id>-rig.glb`; README-Abschnitt „Riggen“.

**Interfaces – Produces:** GLB je Figur mit einem `SkinnedMesh`-Satz, Skelett mit UAL-Namen ohne Finger (`DEF-hips`, `DEF-spine.001…003`, `DEF-neck`, `DEF-head`, `DEF-shoulder/upper_arm/forearm/hand.L/R`, `DEF-thigh/shin/foot/toe.L/R`) plus `DEF-brust.L/R` (Kind von `DEF-spine.003`), `DEF-po.L/R` (Kind von `DEF-hips`); Animationen mit genau den UAL-Clipnamen aus den Global Constraints; Blickrichtung +Z wie die Quelle (Spiel dreht wie bisher).

- Aufruf: `python3 riggen.py <figur.glb> <landmarken.json> <ual.gltf> <aus.glb>`.
- Landmarken-JSON: Weltkoordinaten der Gelenke im Originalmodell (Kopf, Hals, Schultern, Ellbogen, Handgelenke, Hüfte, Knie, Knöchel, Zehen, Brust-/Po-Mitten). Ermittlung: `rig-pruefen.py --landmarken` rendert Vorder-/Seitenansicht mit Raster; Werte ablesen, eintragen, erneut rendern bis Punkte sitzen.
- Gewichte: `ARMATURE_AUTO`; schlägt Wärmeverteilung fehl → Fallback „Envelope“ nur für betroffene Teilnetze, im Log ausgeben. Brust-/Po-Knochen: Gewicht auf Kugelbereich um die Landmarke begrenzen (Radius in JSON).
- Übertragen: UAL-Armatur auf Figurengröße skalieren, Figuren-Knochen per `COPY_ROTATION` (World→World mit Rest-Versatz) + Hüfte `COPY_LOCATION` folgen lassen, je Clip backen (`nla.bake`, visual keying), Constraints entfernen.
- Export: `export_scene.gltf` mit Animationen, danach `gltf-transform` wie README (Texturen 4096 webp, ohne meshopt-Komprimierung).
- `rig-pruefen.py <rig.glb> <clip> <frame>`: rendert Bild nach `assets-quelle/figuren/rig-<id>-<clip>.png`.
- [ ] Prüfung Nyxpaw: Renders `Idle_Loop`, `Jog_Fwd_Loop` (Bild 10), `Pistol_Aim_Neutral`, `Crouch_Idle_Loop` – ansehen: keine Risse, Achseln/Hüfte/Knie sauber, Haare folgen Kopf, Füße auf dem Boden. Nahaufnahme Gesicht/Oberkörper gegen `vergleich-*.png` → scharf.
- [ ] Commit `feat: Rig-Werkzeug und Nyxpaw geriggt`.

### Task 5: Ofelia und Skimaske riggen

**Files:** `landmarken/ofelia.json`, `landmarken/skimaske.json`, Ausgaben `*-rig.glb`

- [ ] Ofelia wie Task 4 inkl. Prüf-Renders → Commit.
- [ ] Skimaske: zusätzlich Waffe in ihrer Hand entfernen (Teilnetz löschen, ggf. `bereich-entfernen.mjs`). Arm-Verzerrung im `Idle_Loop`-Render beurteilen. Ist der hochgehaltene Arm entstellt → **nicht** einbauen, im Stand notieren. Commit.

### Task 6: Feder und Animationszustand (Logik)

**Files:** Create `src/logic/spring.ts`, `src/logic/anim-state.ts`; Tests dazu.

**Interfaces – Produces:**
- `class Spring3 { constructor(stiffness=180, damping=12, maxOffset=0.04); update(dt: number, anchorAccel: Vec3): Vec3 }` – gibt Versatz zurück; `dt` intern auf ≤ 1/30 begrenzt, Versatz auf `maxOffset` (m) begrenzt.
- `type AnimClip = 'Idle_Loop' | … | 'Death01'` (Clipnamen aus Global Constraints).
- `chooseAnim(s: { speed: number; crouched: boolean; grounded: boolean; vy: number; sprint: boolean; aiming: boolean; reloading: boolean; shotAgo: number; dead: boolean; armed: boolean }): { base: AnimClip; upper: AnimClip | null }` – Schwellen: speed < 0,3 Stand, < 3 Gehen, sonst Jog, Sprint wenn `sprint && speed > 4`; geduckt → Crouch-Clips; in der Luft `vy > 0.5` Jump_Start sonst Jump_Loop; tot → Death01; Oberkörper: reloading → Pistol_Reload, shotAgo < 0.15 → Pistol_Shoot, aiming → Pistol_Aim_Neutral, armed → Pistol_Idle_Loop.
- [ ] Tests: jede Schwelle; tot schlägt alles; Feder: konstante Beschleunigung → Versatz pendelt sich ein und bleibt ≤ 0,04; `dt = 5` → endlich und ≤ 0,04; ohne Beschleunigung → Versatz nach 2 s < 0,001.
- [ ] FAIL → umsetzen → PASS; Commit.

### Task 7: Animierte Figur im Spiel

**Files:** Create `src/engine/figure-animator.ts`; Modify `src/engine/figures.ts` (`FigureInfo.rig?: string`), `src/engine/game.ts`, `src/ui/figure-preview.ts`; Test `tests/e2e/figuren.spec.ts` (erweitern)

**Interfaces – Consumes:** Task 4–6. **Produces:** `class FigureAnimator { constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]); update(dt: number, st: Parameters<typeof chooseAnim>[0], bodyAccel: Vec3): void; handBone(): THREE.Bone | null }`; `loadFigure(id)` lädt `rig`-Datei, wenn vorhanden (Klonen mit `SkeletonUtils.clone`), sonst wie bisher; Oberkörper-Clips per Bone-Maske (Knochen ab `DEF-spine.001` aufwärts) über Grund-Clip, Überblenden 0,2 s.
- Lokale Figur und Mitspieler-Avatare nutzen den Animator; Mitspieler-Geschwindigkeit aus Positionsänderung je Bild; `av.scale.y = 0.62` beim Ducken nur noch für Figuren ohne Rig.
- Waffe in der Hand: `buildWeaponModel(id)` an `handBone()` hängen (Skalierung/Versatz als Konstante, in Schulteransicht sichtbar).
- Figurenvorschau im Menü spielt `Idle_Loop`.
- [ ] e2e: Nyxpaw gewählt, Schulter, 2 s vorwärts → aktiver Clip `Jog_Fwd_Loop`; Stillstand → `Idle_Loop`; Waffe hängt an `DEF-hand.R`; Brustknochen-Position ändert sich beim Anlaufen; Koop-Test: Mitspieler mit Ofelia zeigt `Walk`/`Jog`-Clip beim Laufen.
- [ ] `tests/e2e/perf.spec.ts` mit Nyxpaw in Schulter grün (≥ 50 FPS-Ziel wie bisher definiert).
- [ ] Commit `feat: animierte Figuren mit Federphysik`.

### Task 8: Abschluss

**Files:** `public/assets/LIZENZEN.md`, `assets-quelle/figuren/README.md`, `docs/superpowers/plans/2026-12-06-ansicht-rig-ledger.md`

- [ ] UAL (Quaternius, CC0) in LIZENZEN; README-Abschnitt Riggen; Ledger mit Entscheidungen.
- [ ] `npm test`, `npm run build`, `npx playwright test` grün.
- [ ] Merge nach `main`, Pages-Veröffentlichung prüfen (Seite lädt, Figur wählbar).
