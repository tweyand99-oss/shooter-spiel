import * as THREE from 'three';

/**
 * Platzhalter-Siedlung „Glutfeld“ (Stufe 1): Sackgasse 40 × 16 m, zwei Häuser
 * gegenüber mit je 2 vernagelten Fenstern zum eingezäunten Garten,
 * 3 Lava-Risse auf der Straße. Benennung wie in einer Blender-Karte
 * (siehe map-markers.ts), damit dieselbe Lade-Logik greift.
 *
 * Koordinaten: x entlang der Straße, z quer. Haus links bei z < 0, rechts bei z > 0.
 */
export function buildGrayboxMap(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'graybox';

  const mat = {
    gras: new THREE.MeshLambertMaterial({ color: 0x3d4a2c }),
    strasse: new THREE.MeshLambertMaterial({ color: 0x2c2c30 }),
    wandL: new THREE.MeshLambertMaterial({ color: 0xc9b48a }),
    wandR: new THREE.MeshLambertMaterial({ color: 0x9fb4b8 }),
    dach: new THREE.MeshLambertMaterial({ color: 0x5a3a32 }),
    boden: new THREE.MeshLambertMaterial({ color: 0x6b5440 }),
    zaun: new THREE.MeshLambertMaterial({ color: 0xd8d0c0 }),
    hecke: new THREE.MeshLambertMaterial({ color: 0x24361f }),
    tuer: new THREE.MeshLambertMaterial({ color: 0x7a2e22 }),
    auto: new THREE.MeshLambertMaterial({ color: 0x4f7c8a }),
    lava: new THREE.MeshBasicMaterial({ color: 0xff5a14 }),
  };

  const box = (name: string, m: THREE.Material, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
    mesh.name = name;
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const marker = (name: string, x: number, y: number, z: number, rotY = 0, scale = 1) => {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.set(x, y, z);
    o.rotation.y = rotY;
    o.scale.setScalar(scale);
    root.add(o);
    return o;
  };
  /** Wand von (x1,z1) nach (x2,z2) (achsparallel) mit Lücken [von, bis] entlang der Wand. */
  const wall = (name: string, m: THREE.Material, x1: number, z1: number, x2: number, z2: number, h: number, gaps: [number, number][] = [], thick = 0.3) => {
    const alongX = z1 === z2;
    const a = alongX ? Math.min(x1, x2) : Math.min(z1, z2);
    const b = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
    const cuts = [...gaps].sort((p, q) => p[0] - q[0]);
    let cur = a;
    let i = 0;
    const seg = (s: number, e: number) => {
      if (e - s < 0.01) return;
      const mid = (s + e) / 2;
      if (alongX) box(`${name}_${i++}`, m, mid, h / 2, z1, e - s, h, thick);
      else box(`${name}_${i++}`, m, x1, h / 2, mid, thick, h, e - s);
    };
    for (const [gs, ge] of cuts) { seg(cur, gs); cur = ge; }
    seg(cur, b);
  };

  // Boden (Gras) und Straße
  box('boden', mat.gras, 0, -0.25, 0, 90, 0.5, 70);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(40, 16).rotateX(-Math.PI / 2), mat.strasse);
  street.name = 'deko_strasse';
  street.position.set(0, 0.01, 0);
  street.receiveShadow = true;
  root.add(street);

  // Einfriedung der Straße: Hecken links/rechts der Häuser und an beiden Enden
  // In jeder Hecke ein Fenster zur Straße [T 09.12.: auch bei verschlossenen Türen Punkte sammeln]
  const HECKEN_FENSTER = 13;
  const gap = (x: number): [number, number] => [x - 0.7, x + 0.7];
  wall('hecke_n', mat.hecke, -20, -8, -6, -8, 2.2, [gap(-HECKEN_FENSTER)]);
  wall('hecke_n2', mat.hecke, 6, -8, 20, -8, 2.2, [gap(HECKEN_FENSTER)]);
  wall('hecke_s', mat.hecke, -20, 8, -6, 8, 2.2, [gap(-HECKEN_FENSTER)]);
  wall('hecke_s2', mat.hecke, 6, 8, 20, 8, 2.2, [gap(HECKEN_FENSTER)]);
  let nr = 0;
  for (const zh of [-8, 8]) {
    for (const x of [-HECKEN_FENSTER, HECKEN_FENSTER]) {
      nr++;
      box(`deko_bruestung_hecke_${nr}`, mat.hecke, x, 0.45, zh, 1.4, 0.9, 0.3);
      const sperre = box(`sperre_fenster_hecke_${nr}`, mat.hecke, x, 1.5, zh, 1.4, 3, 0.3);
      sperre.visible = false;
      // Barrikade: lokale +Z zeigt zur Straße; der Zombie kommt von draußen hinter der Hecke
      marker(`barrikade_strasse_${nr}`, x, 0, zh, zh < 0 ? 0 : Math.PI);
      marker(`zombie_spawn_strasse_${4 + nr}`, x, 0, zh < 0 ? -12 : 12);
    }
  }
  wall('mauer_w', mat.hecke, -20, -8, -20, 8, 2.2);
  wall('mauer_o', mat.hecke, 20, -8, 20, 8, 2.2);

  // Zwei Häuser (10 m breit, 10 m tief, 3 m hoch)
  const house = (side: 'links' | 'rechts') => {
    const s = side === 'links' ? -1 : 1; // Richtung vom Straßenrand weg
    const zFront = 8 * s;
    const zBack = 18 * s;
    const m = side === 'links' ? mat.wandL : mat.wandR;
    const zone = `haus_${side}`;
    wall(`haus_${side}_front`, m, -6, zFront, 6, zFront, 3, [[-0.8, 0.8]]); // Tür
    wall(`haus_${side}_hinten`, m, -6, zBack, 6, zBack, 3, [[-3.7, -2.3], [2.3, 3.7]]); // 2 Fenster
    wall(`haus_${side}_seite_w`, m, -6, zFront, -6, zBack, 3);
    wall(`haus_${side}_seite_o`, m, 6, zFront, 6, zBack, 3);
    box(`haus_${side}_dach`, mat.dach, 0, 3.15, (zFront + zBack) / 2, 12.4, 0.3, 10.4);
    // Fenster: Sturz oben (fest), Brüstung nur Deko, Sperre nur für Spieler
    for (const x of [-3, 3]) {
      box(`haus_${side}_sturz_${x}`, m, x, 2.6, zBack, 1.4, 0.8, 0.3);
      box(`deko_bruestung_${side}_${x}`, m, x, 0.45, zBack, 1.4, 0.9, 0.3);
      const sperre = box(`sperre_fenster_${side}_${x}`, m, x, 1.5, zBack, 1.4, 3, 0.3);
      sperre.visible = false;
      // Barrikade: lokale +Z zeigt ins Haus
      marker(`barrikade_${side}_${x < 0 ? 1 : 2}`, x, 0, zBack, side === 'links' ? 0 : Math.PI);
    }
    // Tür = Zonenkauf (Mesh wird beim Kauf entfernt)
    const door = box(`zone_${zone}_750`, mat.tuer, 0, 1.1, zFront, 1.6, 2.2, 0.2);
    door.userData.zone = zone;
    // Garten hinter dem Haus, rundum eingezäunt
    const zG = 26 * s;
    wall(`zaun_${side}_w`, mat.zaun, -6, zBack, -6, zG, 1.6, [], 0.15);
    wall(`zaun_${side}_o`, mat.zaun, 6, zBack, 6, zG, 1.6, [], 0.15);
    wall(`zaun_${side}_hinten`, mat.zaun, -6, zG, 6, zG, 1.6, [], 0.15);
    marker(`zombie_spawn_${zone}_1`, -3, 0, 24 * s);
    marker(`zombie_spawn_${zone}_2`, 3, 0, 24 * s);
    marker(`waffenkiste_${zone}`, 4, 0, 11 * s, 0);
  };
  house('links');
  house('rechts');

  // Auto als Deckung
  box('auto_karosserie', mat.auto, 8, 0.7, -4.5, 4.2, 1.0, 1.8);
  box('auto_dach', mat.auto, 7.7, 1.45, -4.5, 2.2, 0.6, 1.6);

  // Lava-Risse (Radius = scale.x)
  for (const [i, x, z, r] of [[1, -12, 2, 1.2], [2, 2, 3.5, 1.0], [3, 12, -1.5, 1.4]] as const) {
    const lava = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), mat.lava);
    lava.name = `lava_${i}`;
    lava.position.set(x, 0.03, z);
    lava.scale.set(r, 1, r);
    root.add(lava);
    const glow = new THREE.PointLight(0xff5a14, 6, r * 5, 2);
    glow.userData.lavaLight = true;
    glow.name = `deko_glut_${i}`;
    glow.position.set(x, 0.6, z);
    root.add(glow);
  }

  // Spieler, Straßen-Spawns, Zonen, Waffenkiste
  marker('spieler_start_1', -2, 0, 0, Math.PI / 2);
  marker('spieler_start_2', 2, 0, 0, -Math.PI / 2);
  marker('spieler_start_3', 0, 0, -2, 0); // Koop bis 4 [T 10.12.]
  marker('spieler_start_4', 0, 0, 2, Math.PI);
  marker('zone_strasse_0', 0, 0, 0);
  // Gullys: hier kriechen die Kriecher heraus
  for (const [i, x, z] of [[1, -8, -4], [2, 6, 5], [3, 14, -6]] as const) {
    marker(`gully_${i}`, x, 0, z);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 16), new THREE.MeshLambertMaterial({ color: 0x1c1c1c }));
    lid.name = `deko_gully_${i}`;
    lid.position.set(x, 0.011, z);
    root.add(lid);
  }
  marker('zombie_spawn_strasse_1', -18, 0, -5);
  marker('zombie_spawn_strasse_2', -18, 0, 5);
  marker('zombie_spawn_strasse_3', 18, 0, -5);
  marker('zombie_spawn_strasse_4', 18, 0, 5);
  marker('waffenkiste_strasse', 15, 0, 6, Math.PI);

  // Kaufstellen (Paket 2A, verteilt wie bei CoD): am Start Munitionskiste + 2 billige Wandwaffen,
  // die teureren Wandkäufe in den Häusern (hinter den Türen). rot: lokale +Z zeigt von der Wand zum Spieler.
  marker('munitionskiste_1', -15, 0, -6.6, 0);
  marker('wandkauf_feldkarabiner', -4, 0, -7.85, 0); // Hausfront links, Straßenseite
  marker('wandkauf_revolver', 4, 0, 7.85, Math.PI); // Hausfront rechts, Straßenseite
  marker('wandkauf_smg', -5.85, 0, -12, Math.PI / 2); // Haus links, Westwand innen
  marker('wandkauf_schrotflinte', 5.85, 0, -14, -Math.PI / 2); // Haus links, Ostwand innen
  marker('wandkauf_sturmgewehr', -5.85, 0, 12, Math.PI / 2); // Haus rechts, Westwand innen
  marker('wandkauf_schlachtermesser', 5.85, 0, 14, -Math.PI / 2); // Haus rechts, Ostwand innen
  // Stationen (Paket 2B): Westen an der Straße (Ostende), der Rest hinter den Türen
  marker('station_weste', 19.4, 0, -3, -Math.PI / 2); // Straße, Ostende an der Mauer
  marker('station_spezial', -3.5, 0, -8.6, Math.PI); // Haus links, an der Front innen
  marker('station_werkstatt', 0, 0, -17.4, 0); // Haus links, hinten zwischen den Fenstern
  marker('station_presse', 0, 0, 17.2, Math.PI); // Haus rechts, hinten
  // Serum-Automaten (Paket 4, verteilt wie bei CoD): Wiederkehr und Stahlhaut am Start, der Rest weiter weg
  marker('station_perk_wiederkehr', -10, 0, -7.4, 0);
  marker('station_perk_stahlhaut', 10, 0, 7.4, Math.PI);
  marker('station_perk_ausdauer', -15, 0, 7.4, Math.PI);
  marker('station_perk_faustschlag', 16, 0, -7.4, 0);
  marker('station_perk_flinkhand', -5.5, 0, -16.5, Math.PI / 2); // Haus links
  marker('station_perk_doppelschlag', 5.5, 0, -16.8, -Math.PI / 2); // Haus links
  marker('station_perk_packesel', -5.5, 0, 16.5, Math.PI / 2); // Haus rechts
  marker('station_perk_kopfjaeger', -5.5, 0, 9.5, Math.PI / 2); // Haus rechts
  marker('station_perk_elementarschuss', 5.5, 0, 16.8, -Math.PI / 2); // Haus rechts

  return root;
}
