# Figuren (vorbereitet, noch nicht im Spiel)

Verkleinert aus den Original-Downloads (Sketchfab), noch **ohne Skelett**. Werden erst mit dem Figuren-Plan eingebaut.
Alle CC BY – Ersteller beim Einbau in `public/assets/LIZENZEN.md` und im Abspann nennen.

| Datei | Ersteller | Dreiecke | Haltung | Verwendung |
|---|---|---|---|---|
| nyxpaw-the-midnight-cat-burglar.glb | Atahan3D | 150.000, verdeckte Flächen entfernt – geprüft scharf | T-Pose | Spielfigur |
| ofelia.glb | Zizian1987 (sketchfab.com/3d-models/ofelia-fa0ad6189f6841d9aa25693781cc0fe1) | 106.500, ohne Normal-Map (die war fehlerhaft) – geprüft scharf | A-Pose | Spielfigur |
| sexy-gangsta-girl-2.glb | EXOTIKA (@exotika.3d) | 150.000 – geprüft scharf | stehend, Waffe hoch | Spielfigur |
| sexy-gangsta-girl-3.glb | EXOTIKA (@exotika.3d) | 150.000, **Hund entfernt** – geprüft scharf | stehend | Spielfigur; Nike-Logos auf Socken/Schuhen aus Textur entfernen |
| vaelshira-the-crimson-shadowblade.glb | Atahan3D | 200.000, Texturen 4096, ohne Geometrie-Komprimierung – geprüft scharf | kniend | erst umposen |
| kavrina-the-urban-trailblazer.glb | Atahan3D | 197.000, verdeckte Haut unter dem Shirt entfernt – geprüft scharf | hockend | erst umposen |
| zelinne-the-olive-night-muse.glb | Atahan3D | 100.000, Texturen 4096 – geprüft scharf | hockend | erst umposen |
| caligrath-the-wraithfire-castellan.glb | Atahan3D | 14.900 | stehend | Boss/Sondergegner |
| nullsaint-the-crimson-ascendant.glb | Atahan3D | 39.800 | stehend | Boss/Sondergegner |
| hollowbrand-the-chainhook-executioner.glb | Atahan3D | 48.800 | stehend | Boss/Sondergegner |

Nicht übernommen: MIELSIE (wirkt puppenhaft/sehr jung – widerspricht „eindeutig erwachsen“ und „kein Anime“).

Frauenfiguren auf Wunsch von Timo feiner (05.12.): ca. 45.000 Dreiecke, Texturen 2048 px, geglättete Normalen.

Ablauf: `node vereinfachen.mjs ein.glb aus.glb 45000` (Normalen werden entfernt und nach dem Vereinfachen geglättet neu berechnet), danach
`gltf-transform optimize aus.glb fertig.glb --no-simplify --texture-size 2048 --texture-compress webp --compress meshopt`.
Laden im Spiel mit `GLTFLoader.setMeshoptDecoder(MeshoptDecoder)`, fehlende Normalen mit `computeVertexNormals()`.

## Schärfe-Prüfung (05.12.2026)

Nahaufnahmen Original (links) gegen neu (rechts): `vergleich-*.png`. Vorschau-Hinweis: Texturen vor dem Zeichnen mit `renderer.initTexture` hochladen – sonst fehlt beim ersten Bild die Normal-Map und der Vergleich täuscht.
Erkenntnisse: `--compress meshopt` (Quantisierung) war nicht die Ursache; Ofelias Normal-Map des Originals ist fleckig; Kavrina (KI-Modell mit doppelter Haut/Kleidung) verträgt kein Vereinfachen ohne Aufräumen.
Waffen: Colt Peacemaker = Wilbruh (@mirz1911), CC BY; Utility Knife = Veerle Zandstra (@veerle_zandstra), CC BY (Schriftzug „DeWelt“ aus der Textur entfernen).

## Fertig (05.12.2026 spät)

Alle 7 Frauen geprüft scharf (Nahaufnahmen `vergleich-*.png`, Gesamtbild `vorschau-frauen.png`). Ablauf je Figur:
1. `node verdeckt-entfernen.mjs roh.glb sauber.glb 26` – entfernt Dreiecke, von denen kein Strahl ins Freie kommt (Haut unter Kleidung; nötig bei KI-Modellen, sonst Flecken nach dem Vereinfachen)
2. nur Girl 3: `node bereich-entfernen.mjs … 0.595 0.42` (Hund weg)
3. `gltf-transform optimize sauber.glb fertig.glb --simplify-ratio <Ziel/Dreiecke> --simplify-error 0.002 --texture-size 4096 --texture-compress webp --compress false`
   (ohne meshopt-Komprimierung; Ofelia zusätzlich ohne Normal-Map via `ohne-normalmap.mjs`)
Größen: 1,5–14,5 MB je Figur. Im Spiel später nur die gewählte(n) Figur(en) laden.
Offen vor dem Einbau: Nike-Logos (Girl 3), Skelett/Rig + Brust-/Po-Physik, Umposen der hockenden/knienden.

## Riggen (06.12.2026)

Blender 5.3 als Python-Modul (`pip install bpy==5.3.0 --break-system-packages`), Animationen: Quaternius Universal Animation Library (Standard, CC0), glTF-Spiegel `github.com/J-Ponzo/gltf-universal-animation-library`.

1. Gelenkpunkte ablesen: Punktwolke (Vorder-/Seitenansicht mit Raster) erzeugen, Werte in `landmarken/<id>.json` eintragen (Blender-Koordinaten: Z oben, Blick nach −Y, `.L` = +X).
2. `python3 riggen.py <figur.glb> landmarken/<id>.json <ual.gltf> rig-tmp/<id>.glb`
   - Gewichte über eine geschlossene Voxel-Hülle (die Wärmeverteilung scheitert an offenen KI-Netzen), geglättet, auf 4 Einflüsse begrenzt, punktgenau auf die Figur übertragen; Ausreißer (Hauptknochen viel weiter weg als der nächste) bekommen den nächsten Knochen.
   - Brust-/Po-Knochen (`DEF-brust.L/R`, `DEF-po.L/R`) mit weicher Kugel (Radius in der JSON) für die Federphysik.
   - Clips werden über Weltdrehungen übertragen, Ruhe-Richtungen vorher angeglichen → T- und A-Pose gehen.
3. Prüfen: `npx vite` starten, dann `node rig-pruefen.mjs <glb> "Clip:Anteil:Ansicht,…" bild.png` (Ansicht v/s/h/n/d; unbekannter Clip = Ruhepose).
4. `gltf-transform optimize rig-tmp/<id>.glb ../../public/assets/figuren/<id>-rig.glb --no-simplify --no-join --no-flatten --no-instance --texture-size 4096 --texture-compress webp --compress false`

Ergebnis Nyxpaw: `rig-nyxpaw-posen.png`, Schärfe gegen Original `rig-nyxpaw-schaerfe.png` (gleich).

Ofelia (A-Pose): `landmarken/ofelia.json` mit Haar-Erkennung (`haar`: Farbton/Sättigung/Höhe; je Netz-Insel abgestimmt, oben Kopf, unten anteilig Körper). Grenze: Beim starken Vorbeugen (Ducken/Sprinten) liegen die langen Haare zerzaust auf den Schultern – bräuchte Haar-Knochen/Physik. Posen `rig-ofelia-posen.png`, Schärfe Original/Rig/Nyxpaw `rig-schaerfe.png`.
Beide Rig-Dateien mit `--compress meshopt` (2,1–2,2 MB, Schärfe unverändert).
Skimaske (Girl 2) **nicht** geriggt: rechter Arm eng gefaltet (Unter- an Oberarm), Waffe mit der Hand verschmolzen → würde beim Strecken reißen. Bräuchte erst Umposen/Trennen in Blender.

## Mira (Meshy, 10.12.2026)

Quelle: Timos `fertiges_modell_game_ready.glb` (Meshy, Draco-komprimiert, eigenes 24-Knochen-Skelett).
1. `npx @gltf-transform/cli copy ein.glb roh.glb` (Draco entpacken – Blender-Modul hat keine Draco-Bibliothek)
2. `python3 entskelett.py -- roh.glb ohne.glb` – Meshy-Skelett und Gewichte entfernen (sonst Risse beim Bewegen)
3. Landmarken direkt aus den Meshy-Gelenken abgeleitet: `landmarken/meshy.json`
4. `riggen.py`, dann `optimize --simplify-ratio 0.31 … --texture-size 2048 --texture-compress webp --compress meshopt` → 1,4 MB, ca. 60.000 Dreiecke
Posen: `rig-mira-posen.png`. Bekannt: eine Haarsträhne steht beim Zielen/Ducken seitlich ab (bräuchte `haar` in der JSON).

## Crimson, Scarlet, Sunny (Meshy, 11.12.2026)

Quellen: Timos Quad-Remesh-Exporte (ohne Skelett). Crimson/Scarlet vorher auf ca. 65.000 Dreiecke vereinfacht (`gltf-transform simplify`), Sunny unverändert (56.000).
Landmarken aus Raster-Ansichten (Vorder-/Seitenansicht mit 5-cm-Gitter) abgelesen: `landmarken/{crimson,scarlet,blond}.json`.
Danach `riggen.py` und `optimize --no-simplify … --texture-size 2048 --texture-compress webp --compress meshopt` (1,3–1,8 MB).
Golden Shoreline scheitert: Hände liegen an den Oberschenkeln → Arm-/Bein-Gewichte vermischen sich (Risse). Braucht A-Pose.
