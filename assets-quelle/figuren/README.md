# Figuren (vorbereitet, noch nicht im Spiel)

Verkleinert aus den Original-Downloads (Sketchfab), noch **ohne Skelett**. Werden erst mit dem Figuren-Plan eingebaut.
Alle CC BY – Ersteller beim Einbau in `public/assets/LIZENZEN.md` und im Abspann nennen.

| Datei | Ersteller | Dreiecke | Haltung | Verwendung |
|---|---|---|---|---|
| nyxpaw-the-midnight-cat-burglar.glb | Atahan3D | 45.000 | T-Pose | Spielfigur |
| ofelia.glb | Zizian1987 (sketchfab.com/3d-models/ofelia-fa0ad6189f6841d9aa25693781cc0fe1) | 106.500, ohne Normal-Map (die war fehlerhaft) – geprüft scharf | A-Pose | Spielfigur |
| sexy-gangsta-girl-2.glb | EXOTIKA (@exotika.3d) | 45.000 | stehend, Waffe hoch | Spielfigur |
| sexy-gangsta-girl-3.glb | EXOTIKA (@exotika.3d) | 45.000 | stehend, Hund im Modell | Spielfigur (Hund abtrennen) |
| vaelshira-the-crimson-shadowblade.glb | Atahan3D | 200.000, Texturen 4096, ohne Geometrie-Komprimierung – geprüft scharf | kniend | erst umposen |
| kavrina-the-urban-trailblazer.glb | Atahan3D | 45.000 – **noch nicht scharf**: Haut stößt nach dem Vereinfachen durchs Shirt (helle Flecken); in Blender verdeckte Hautschicht entfernen, dann neu vereinfachen | hockend | erst umposen |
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
