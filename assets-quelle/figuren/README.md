# Figuren (vorbereitet, noch nicht im Spiel)

Verkleinert aus den Original-Downloads (Sketchfab), noch **ohne Skelett**. Werden erst mit dem Figuren-Plan eingebaut.
Alle CC BY – Ersteller beim Einbau in `public/assets/LIZENZEN.md` und im Abspann nennen.

| Datei | Ersteller | Dreiecke | Haltung | Verwendung |
|---|---|---|---|---|
| nyxpaw-the-midnight-cat-burglar.glb | Atahan3D | 15.000 | T-Pose | Spielfigur |
| ofelia.glb | Nutzer 493caf… (Link bestätigen) | 29.700 | A-Pose | Spielfigur |
| sexy-gangsta-girl-2.glb | EXOTIKA (@exotika.3d) | 15.000 | stehend, Waffe hoch | Spielfigur |
| sexy-gangsta-girl-3.glb | EXOTIKA (@exotika.3d) | 15.000 | stehend, Hund im Modell | Spielfigur (Hund abtrennen) |
| vaelshira-the-crimson-shadowblade.glb | Atahan3D | 15.000 | kniend | erst umposen |
| kavrina-the-urban-trailblazer.glb | Atahan3D | 15.000 | hockend | erst umposen |
| zelinne-the-olive-night-muse.glb | Atahan3D | 15.000 | hockend | erst umposen |
| caligrath-the-wraithfire-castellan.glb | Atahan3D | 14.900 | stehend | Boss/Sondergegner |
| nullsaint-the-crimson-ascendant.glb | Atahan3D | 39.800 | stehend | Boss/Sondergegner |
| hollowbrand-the-chainhook-executioner.glb | Atahan3D | 48.800 | stehend | Boss/Sondergegner |

Nicht übernommen: MIELSIE (wirkt puppenhaft/sehr jung – widerspricht „eindeutig erwachsen“ und „kein Anime“).

Ablauf: `node vereinfachen.mjs ein.glb aus.glb 15000` (Normalen werden entfernt und beim Laden neu berechnet), danach
`gltf-transform optimize aus.glb fertig.glb --no-simplify --texture-size 1024 --texture-compress webp --compress meshopt`.
Laden im Spiel mit `GLTFLoader.setMeshoptDecoder(MeshoptDecoder)`, fehlende Normalen mit `computeVertexNormals()`.
