# Lizenzen der Spiel-Inhalte

Erlaubt sind nur Inhalte mit Lizenz **CC0**, **CC BY** oder **CC BY-NC-SA** oder von Timo selbst erstellt.
Jeder neue Inhalt bekommt hier eine Zeile. Fremde Modelle wurden verkleinert/bearbeitet (Dreiecke reduziert, verdeckte Flächen entfernt, Texturen als WebP).

| Datei / Inhalt | Herkunft | Lizenz | Namensnennung |
|---|---|---|---|
| Soundeffekte außer Zombie-Stimmen | im Code erzeugt (`src/engine/audio.ts`) | eigene Arbeit | – |
| sounds/zombies/*.ogg (Zombie-Stimmen, bearbeitet: geschnitten, Tonhöhe, Filter, Hall, Lautheit; Skript `assets-quelle/sounds/aufbereiten.py`) | „Zombies Sound Pack“ (artisticdude), „zombie moans“ (Darsycho), „80 CC0 creature SFX“ #1 und #2 (rubberduck), „Monster Sound Effects Pack“ (Ogrebane) – laut Timo von OpenGameArt | CC0 1.0 (laut Timo, Design 08.12.2026) | freiwillig: artisticdude, Darsycho, rubberduck, Ogrebane |
| Platzhalter-Siedlung, Zombies, Waffen, Standard-Mitspielerfigur | im Code erzeugt (Platzhalter) | eigene Arbeit | – |
| figuren/nyxpaw-the-midnight-cat-burglar.glb | „NYXPAW // The Midnight Cat Burglar“, Sketchfab | CC BY 4.0 | Atahan3D |
| figuren/ofelia.glb | „Ofelia“, Sketchfab (sketchfab.com/3d-models/ofelia-fa0ad6189f6841d9aa25693781cc0fe1) | CC BY 4.0 | Zizian1987 |
| figuren/nyxpaw-rig.glb, figuren/ofelia-rig.glb | wie oben, von uns mit Skelett, Gewichten und Animationen versehen | CC BY 4.0 (Figur) / CC0 (Animationen) | Atahan3D bzw. Zizian1987; Animationen: Quaternius |
| Animationen in den *-rig.glb (Stehen, Gehen, Joggen, Sprinten, Ducken, Springen, Pistole, Sterben) | „Universal Animation Library“ (Standard), quaternius.com, auf die Figuren übertragen | CC0 1.0 | Quaternius (freiwillig) |
| figuren/sexy-gangsta-girl-2.glb | „Sexy Gangsta Girl 2“, Sketchfab | CC BY 4.0 | EXOTIKA (@exotika.3d) |
| figuren/vaelshira-the-crimson-shadowblade.glb | „VAELSHIRA // The Crimson Shadowblade“, Sketchfab | CC BY 4.0 | Atahan3D |
| figuren/kavrina-the-urban-trailblazer.glb | „KAVRINA // The Urban Trailblazer“, Sketchfab | CC BY 4.0 | Atahan3D |
| figuren/zelinne-the-olive-night-muse.glb | „ZELINNE // The Olive Night Muse“, Sketchfab | CC BY 4.0 | Atahan3D |

## Texturen Fabrik „Glutwerk“ (`assets/texturen/`, 10.12.2026)

Poly Haven (https://polyhaven.com), **CC0** (gemeinfrei, keine Namensnennung nötig), bezogen über die GitHub-Spiegel
`zuujis-cc0/polyhaven-textures-concrete`, `-metal`, `-wood`; auf 512 px verkleinert (Farbe, Normal GL, ARM).
concrete_floor_worn_001, concrete_floor_painted, brushed_concrete, concrete_wall_008, beige_wall_001,
factory_wall, corrugated_iron_02, rusty_metal_02, container_side, painted_metal_shutter, metal_grate_rusty,
rust_coarse_01, brown_planks_05.

## Figur „Mira“ (`figuren/meshy-rig.glb`, 10.12.2026)

Eigenes Modell von Timo Weyand, erstellt mit Meshy AI (Datei `fertiges_modell_game_ready.glb`). Mitgeliefertes Meshy-Skelett entfernt und mit `riggen.py` neu geriggt; Animationen: Quaternius Universal Animation Library (CC0).

## Ausstattung und Umgebungslicht Fabrik „Glutwerk“ (`assets/modelle/`, `assets/himmel/`, 10.12.2026)

Poly Haven (https://polyhaven.com), **CC0**, bezogen über die GitHub-Spiegel `zuujis-cc0/polyhaven-models-*` und
`zuujis-cc0/polyhaven-hdris-industrial`. Modelle mit gltf-transform vereinfacht, Texturen als WebP (512–1024 px), meshopt.
Modelle: Barrel_01, Barrel_02, barrel_03, cardboard_box_01, concrete_road_barrier, covered_car, exterior_aircon_unit,
korean_fire_extinguisher_01, metal_jerrycan, metal_tool_chest, metal_trash_can, old_tyre, overhead_crane,
portable_generator, portable_welding_cart, power_box_01, propane_tank, utility_box_01, water_manhole_cover,
wooden_crate_02, wooden_military_crate. Panorama: factory_yard (1K, HDR).

## Figuren „Crimson“, „Scarlet“, „Sunny“ (`figuren/crimson-rig.glb`, `scarlet-rig.glb`, `blond-rig.glb`, 11.12.2026)

Eigene Modelle von Timo Weyand, erstellt mit Meshy AI (Quad-Remesh-Fassungen „Crimson Lace Elegance“, „scarlet elegance apose“,
„blonde woman textured“). Mit `riggen.py` geriggt (inkl. Brust-/Po-Federknochen); Animationen: Quaternius Universal Animation Library (CC0).

## Stationen, Rolltor, Barrikadenbrett (`modelle/meshy_*.glb`, 11.12.2026)

Eigene Modelle von Timo Weyand, erstellt mit Meshy AI: armor_vest_station, perk_vending_machine, special_weapon_station,
workbench, roll_up_gate, barricade_plank. Mit gltf-transform stark vereinfacht (Texturen WebP 512–1024 px, meshopt).

## Weitere Meshy-Modelle (`modelle/meshy_*.glb`, 11.12.2026)

Eigene Modelle von Timo Weyand, erstellt mit Meshy AI: mystery_box, slag_press, steam_boiler, zombie_containment_cage,
blast_furnace, freight_boxcar, semi_truck, foundry_ladle, reinforced_container, open_wagon, armed_forklift,
zombie_lab_rack, combat_hypercar, server_gaming_lounge, saschas_wiesel_diorama, mikes_dream_vault_diorama,
hypercar_workshop_diorama. Mit gltf-transform vereinfacht (Texturen WebP 1024 px, meshopt).
Hinweis: Der Stapler trägt im Modell den Schriftzug einer echten Marke (Hyster) – vor einer Veröffentlichung
außerhalb des Hobby-Projekts aus der Textur entfernen. Marcos Lounge (`meshy_marcos_lounge_diorama.glb`): Figuren im Regal per Skript umgefärbt und Embleme aufgelöst (eigene bunte Comic-/Anime-Helden statt der erkennbaren Marvel-/One-Piece-Figuren).
