import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PropName, PropPlacement } from './props';

/**
 * Fabrik-Karte „Glutwerk“ [T 10.12.: Fabrik/Industriegelände, mittel, 6 Bereiche, ersetzt die Siedlung].
 * Aufbau (x nach Osten, z nach Norden, Meter):
 *   Werkhof (Start, x −20…20, z −15…15)
 *   → Lagerhalle 750 (x −20…10, z 15…40) → Verwaltung 1000 (x −40…−20, z 15…35)
 *                                       → Gießerei 1250 (x 10…40, z 15…45) → Kesselhaus 1500 (x 10…40, z 45…60)
 *   → Verladebahnhof 1000 (x 20…55, z −15…15)
 * Benennung wie in einer Blender-Karte (siehe map-markers.ts). Texturen: Poly Haven (CC0), 512 px.
 * Dächer werfen keinen Schatten (Innenräume bleiben ohne teure Lampen hell genug).
 */

type TexKey =
  | 'concrete_floor_worn_001' | 'concrete_floor_painted' | 'brushed_concrete' | 'concrete_wall_008' | 'beige_wall_001'
  | 'factory_wall' | 'corrugated_iron_02' | 'rusty_metal_02' | 'container_side' | 'painted_metal_shutter'
  | 'metal_grate_rusty' | 'brown_planks_05' | 'rust_coarse_01';

const TEX_BASE = `${import.meta.env.BASE_URL}assets/texturen/`;

/** Material mit Farb-, Normal- und ARM-Textur (AO/Rauheit/Metall); `tile` = Meter je Kachel. */
function makeMaterials() {
  const loader = new THREE.TextureLoader();
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const tex = (key: TexKey, kind: 'diff' | 'nor' | 'arm') => {
    const t = loader.load(`${TEX_BASE}${key}_${kind}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return (key: TexKey, opts: { metal?: boolean; tint?: number } = {}) => {
    const id = `${key}|${opts.metal ? 1 : 0}|${opts.tint ?? ''}`;
    let m = cache.get(id);
    if (!m) {
      const arm = tex(key, 'arm');
      m = new THREE.MeshStandardMaterial({
        map: tex(key, 'diff'),
        normalMap: tex(key, 'nor'),
        roughnessMap: arm,
        aoMap: arm,
        metalnessMap: opts.metal ? arm : null,
        metalness: opts.metal ? 1 : 0,
        roughness: 1,
        color: opts.tint ?? 0xffffff,
      });
      m.name = key;
      cache.set(id, m);
    }
    return m;
  };
}

/** UVs einer Box nach Weltgröße skalieren, damit die Texturen nicht gestreckt werden. */
function tileBox(geo: THREE.BoxGeometry, sx: number, sy: number, sz: number, tile: number) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  // Reihenfolge der Seiten: +x, −x, +y, −y, +z, −z (je 4 Ecken)
  const size: [number, number][] = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * size[f][0] / tile, uv.getY(i) * size[f][1] / tile);
    }
  }
  uv.needsUpdate = true;
}

export function buildFactoryMap(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'glutwerk';
  const M = makeMaterials();
  const mat = {
    hof: M('concrete_floor_worn_001'),
    aussen: M('brushed_concrete', { tint: 0x9a9a9a }),
    mauer: M('concrete_wall_008'),
    halle: M('factory_wall'),
    hallenBoden: M('concrete_floor_worn_001', { tint: 0xb8b0a8 }),
    buero: M('beige_wall_001'),
    bueroBoden: M('concrete_floor_painted'),
    dach: M('corrugated_iron_02', { metal: true }),
    rost: M('rusty_metal_02', { metal: true }),
    rostGrob: M('rust_coarse_01', { metal: true }),
    container: M('container_side', { metal: true }),
    tor: M('painted_metal_shutter', { metal: true }),
    gitter: M('metal_grate_rusty', { metal: true }),
    holz: M('brown_planks_05'),
    // Farben über 1 (linear): leuchten mit Bloom, bleiben ohne Bloom kräftig
    lava: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4a10).multiplyScalar(2.2) }),
    fensterLicht: new THREE.MeshBasicMaterial({ color: 0xc8b890 }),
    // Kollisionskästen unter Meshy-Modellen (unsichtbar, kein Schatten)
    huelle: new THREE.MeshBasicMaterial({ visible: false }),
    lampe: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1c8).multiplyScalar(1.5) }),
    schiene: new THREE.MeshStandardMaterial({ color: 0x5a5048, metalness: 0.8, roughness: 0.5 }),
  };

  const box = (name: string, m: THREE.Material, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, tile = 2, shadow = true) => {
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    tileBox(geo, sx, sy, sz, tile);
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = name;
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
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
  const floor = (name: string, m: THREE.Material, x1: number, z1: number, x2: number, z2: number, tile = 3) => {
    const sx = x2 - x1, sz = z2 - z1;
    const geo = new THREE.PlaneGeometry(sx, sz).rotateX(-Math.PI / 2);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx / tile, uv.getY(i) * sz / tile);
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = `deko_boden_${name}`;
    mesh.position.set((x1 + x2) / 2, 0.01, (z1 + z2) / 2);
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  let wallNr = 0;
  /**
   * Achsparallele Wand mit Öffnungen. Öffnung: Tür (`tuer`: Zonenkauf), Fenster (`fenster`: Barrikade)
   * oder offen. Über jeder Öffnung ein Sturz bis zur Wandhöhe.
   */
  type Opening =
    | { at: number; kind: 'tuer'; zone: string; cost: number; width?: number }
    | { at: number; kind: 'fenster'; id: string; inward: number; spawn: [string, number, number] }
    | { at: number; kind: 'offen'; width: number };
  const wall = (m: THREE.Material, x1: number, z1: number, x2: number, z2: number, h: number, openings: Opening[] = [], thick = 0.4, tile = 2.5) => {
    const alongX = z1 === z2;
    const a = alongX ? Math.min(x1, x2) : Math.min(z1, z2);
    const b = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
    const id = `wand_${++wallNr}`;
    const place = (s: number, e: number, y0: number, y1: number, name: string, mm = m) => {
      if (e - s < 0.01 || y1 - y0 < 0.01) return null;
      const mid = (s + e) / 2;
      return alongX
        ? box(name, mm, mid, (y0 + y1) / 2, z1, e - s, y1 - y0, thick, tile)
        : box(name, mm, x1, (y0 + y1) / 2, mid, thick, y1 - y0, e - s, tile);
    };
    const at = (u: number, y: number): [number, number, number] => (alongX ? [u, y, z1] : [x1, y, u]);
    let cur = a;
    let n = 0;
    for (const o of [...openings].sort((p, q) => p.at - q.at)) {
      const w = o.kind === 'fenster' ? 1.4 : (o.width ?? 3);
      const s = o.at - w / 2, e = o.at + w / 2;
      place(cur, s, 0, h, `${id}_${n++}`);
      cur = e;
      if (o.kind === 'offen') {
        place(s, e, Math.min(3.2, h), h, `${id}_sturz_${n++}`);
      } else if (o.kind === 'tuer') {
        const dh = Math.min(3.2, h);
        place(s, e, dh, h, `${id}_sturz_${n++}`);
        const door = place(s, e, 0, dh, `zone_${o.zone}_${o.cost}`, mat.tor);
        if (door) door.userData.zone = o.zone;
      } else {
        place(s, e, 2.2, h, `${id}_sturz_${n++}`);
        place(s, e, 0, 0.9, `deko_bruestung_${o.id}`);
        const sperre = place(s, e, 0, 3, `sperre_fenster_${o.id}`);
        if (sperre) sperre.visible = false;
        const [px, , pz] = at(o.at, 0);
        marker(`barrikade_${o.id}`, px, 0, pz, o.inward);
        marker(`zombie_spawn_${o.spawn[0]}`, o.spawn[1], 0, o.spawn[2]);
      }
    }
    place(cur, b, 0, h, `${id}_${n++}`);
  };
  /** Dach (ohne Schatten), Fläche x1…x2, z1…z2 auf Höhe h. */
  const roof = (name: string, x1: number, z1: number, x2: number, z2: number, h: number) =>
    box(`${name}_dach`, mat.dach, (x1 + x2) / 2, h + 0.15, (z1 + z2) / 2, x2 - x1 + 0.4, 0.3, z2 - z1 + 0.4, 3, false);
  /** Hallenlampe (nur leuchtende Fläche, kein Licht – Leistung). */
  const lamp = (x: number, y: number, z: number) => {
    box(`deko_lampe_${x}_${z}`, mat.lampe, x, y, z, 1.6, 0.12, 0.5, 2, false);
    box(`deko_lampenschirm_${x}_${z}`, mat.rost, x, y + 0.12, z, 1.8, 0.12, 0.7, 2, false);
  };
  /** Fotogescannte Ausstattung; wird nach dem Aufbau von `placeProps` geladen (root.userData.props). */
  const props: PropPlacement[] = [];
  const prop = (p: PropPlacement) => props.push(p);
  /** Kistenstapel aus gescannten Militärkisten (ca. `stack`·`s` m hoch, als Deckung). */
  const crate = (_name: string, x: number, z: number, s = 1.2, stack = 1) => {
    const n = Math.max(1, Math.round((stack * s) / 0.46));
    for (let i = 0; i < n; i++) prop({ prop: 'wooden_military_crate', x, y: i * 0.46, z, rotY: (i % 2) * 0.08 - 0.04 + x * 0.01, solid: true });
  };

  // --- Boden ----------------------------------------------------------------
  box('boden', mat.aussen, 7.5, -0.25, 22.5, 160, 0.5, 140, 4);
  floor('hof', mat.hof, -20, -15, 20, 15, 4);
  floor('lager', mat.hallenBoden, -20, 15, 10, 40);
  floor('verwaltung', mat.bueroBoden, -40, 15, -20, 35);
  floor('giesserei', mat.hallenBoden, 10, 15, 40, 45);
  floor('kesselhaus', mat.gitter, 10, 45, 40, 60, 2);
  floor('bahnhof', mat.hof, 20, -15, 55, 15, 4);

  // --- 1 Werkhof (Start) -------------------------------------------------------
  marker('zone_hof_0', 0, 0, 0);
  wall(mat.mauer, -20, -15, 20, -15, 4, [
    { at: -10, kind: 'fenster', id: 'hof_1', inward: 0, spawn: ['hof_1', -10, -20] },
    { at: 10, kind: 'fenster', id: 'hof_2', inward: 0, spawn: ['hof_2', 10, -20] },
  ]);
  wall(mat.mauer, -20, -15, -20, 15, 4, [
    { at: 0, kind: 'fenster', id: 'hof_3', inward: Math.PI / 2, spawn: ['hof_3', -25, 0] },
  ]);
  wall(mat.mauer, 20, -15, 20, 15, 4, [{ at: 0, kind: 'tuer', zone: 'bahnhof', cost: 1000, width: 4 }]);
  // Pförtnerhaus, Lkw und Container als Deckung
  box('pfoertnerhaus', mat.mauer, -16.5, 1.5, -11.5, 6, 3, 6);
  box('pfoertnerhaus_dach', mat.rost, -16.5, 3.1, -11.5, 6.6, 0.2, 6.6);
  box('deko_pfoertner_fenster', mat.fensterLicht, -13.45, 1.6, -11.5, 0.05, 1, 3, 2, false);
  box('lkw_auflieger', mat.huelle, 6, 1.6, -6, 9, 2.6, 2.5, 3, false);
  box('lkw_kabine', mat.huelle, 0.4, 1.4, -6, 2.2, 2.4, 2.4, 2, false);
  prop({ prop: 'meshy_semi_truck', x: 4.9, y: 0, z: -6, fit: [11.2, 0, 0], shadow: true });
  box('container_hof', mat.huelle, -9, 1.3, 7, 6, 2.6, 2.4, 3, false);
  prop({ prop: 'meshy_reinforced_container', x: -9, y: 0, z: 7, fit: [6, 2.6, 2.4], stretch: true, shadow: true });
  crate('hof_a', -12, -4, 1.2, 2);
  crate('hof_b', -10.6, -4.2, 1.2, 1);
  crate('hof_c', 14, 6, 1.2, 1);
  for (const [i, x, z] of [[1, -6, -10], [2, 4, 4], [3, 14, -2]] as const) {
    marker(`gully_${i}`, x, 0, z);
    prop({ prop: 'water_manhole_cover', x, y: 0.03, z, rotY: i });
  }
  marker('spieler_start_1', -2, 0, 0, Math.PI / 2);
  marker('spieler_start_2', 2, 0, 0, -Math.PI / 2);
  marker('spieler_start_3', 0, 0, -2, 0);
  marker('spieler_start_4', 0, 0, 2, Math.PI);
  marker('waffenkiste_hof', 0, 0, -13.4, 0);
  marker('munitionskiste_1', 15, 0, -14.4, 0);
  marker('wandkauf_feldkarabiner', -4, 0, -14.75, 0);
  marker('wandkauf_revolver', -19.75, 0, -7, Math.PI / 2);
  marker('station_weste', -19.4, 0, 7, Math.PI / 2);
  marker('station_perk_wiederkehr', -10, 0, 14.4, Math.PI);
  marker('station_perk_stahlhaut', 4, 0, 14.4, Math.PI);

  // --- 2 Lagerhalle 750 ----------------------------------------------------------
  const H_LAGER = 8;
  wall(mat.halle, -20, 15, 10, 15, H_LAGER, [{ at: -5, kind: 'tuer', zone: 'lager', cost: 750 }]);
  wall(mat.halle, -20, 40, 10, 40, H_LAGER, [
    { at: -4, kind: 'offen', width: 4 },
    { at: -12, kind: 'fenster', id: 'lager_1', inward: Math.PI, spawn: ['lager_1', -12, 45] },
    { at: 2, kind: 'fenster', id: 'lager_2', inward: Math.PI, spawn: ['lager_2', 2, 45] },
  ]);
  wall(mat.halle, -20, 15, -20, 40, H_LAGER, [{ at: 25, kind: 'tuer', zone: 'verwaltung', cost: 1000 }]);
  wall(mat.halle, 10, 15, 10, 45, H_LAGER, [{ at: 27, kind: 'tuer', zone: 'giesserei', cost: 1250 }]);
  roof('lager', -20, 15, 10, 40, H_LAGER);
  // Regalreihen (mit Lücken als Gänge)
  for (const x of [-13, -6]) {
    for (const [z1, z2] of [[19, 26], [29, 35]]) {
      const zc = (z1 + z2) / 2, len = z2 - z1;
      box(`regal_${x}_${z1}`, mat.rost, x, 2, zc, 1.2, 4, len, 1.5);
      for (let i = 0; i < 3; i++) box(`deko_ware_${x}_${z1}_${i}`, mat.holz, x, 0.5 + i * 1.3, zc, 1.0, 0.9, len - 0.4, 1.2);
    }
  }
  box('gabelstapler', mat.huelle, 3, 1.1, 21, 1.4, 2.2, 2.6, 1.5, false);
  prop({ prop: 'meshy_armed_forklift', x: 3, y: 0, z: 21, rotY: -Math.PI / 2, fit: [2.9, 0, 0], shadow: true });
  crate('lager_a', 5, 33, 1.2, 3);
  crate('lager_b', 6.3, 33, 1.2, 2);
  for (const [x, z] of [[-10, 22], [-10, 33], [2, 27]] as const) lamp(x, H_LAGER - 0.6, z);
  marker('zombie_spawn_lager_3', -24, 0, 38); // Hinterhof hinter der Verwaltung, kommt durch Fenster 1
  marker('waffenkiste_lager', -2, 0, 38.4, Math.PI);
  marker('wandkauf_smg', -19.75, 0, 37, Math.PI / 2);
  marker('wandkauf_schrotflinte', -6, 0, 39.75, Math.PI);
  marker('station_spezial', 9.4, 0, 36, -Math.PI / 2);
  marker('station_perk_flinkhand', -19.4, 0, 31, Math.PI / 2);
  marker('station_perk_doppelschlag', 9.4, 0, 19, -Math.PI / 2);

  // --- 3 Verwaltung 1000 ---------------------------------------------------------
  const H_BUERO = 3.5;
  wall(mat.mauer, -40, 15, -20, 15, H_BUERO);
  wall(mat.mauer, -40, 35, -20, 35, H_BUERO, [{ at: -34, kind: 'offen', width: 4 }]);
  wall(mat.mauer, -40, 15, -40, 35, H_BUERO, [
    { at: 20, kind: 'fenster', id: 'verwaltung_1', inward: Math.PI / 2, spawn: ['verwaltung_1', -45, 20] },
    { at: 30, kind: 'fenster', id: 'verwaltung_2', inward: Math.PI / 2, spawn: ['verwaltung_2', -45, 30] },
  ]);
  // Innenwände (Büros) mit Durchgängen
  // Innenwand x = −30 mit zwei offenen Durchgängen (z 18–20 und 29–31)
  for (const [z1, z2] of [[15, 18], [20, 29], [31, 35]] as const) box(`buero_innenwand_${z1}`, mat.buero, -30, H_BUERO / 2, (z1 + z2) / 2, 0.2, H_BUERO, z2 - z1, 2.5);
  roof('verwaltung', -40, 15, -20, 35, H_BUERO);
  box('schreibtisch_1', mat.holz, -35, 0.4, 18.5, 2.2, 0.8, 1.1, 1);
  box('schreibtisch_2', mat.holz, -25, 0.4, 31, 2.2, 0.8, 1.1, 1);
  box('aktenschrank_1', mat.rost, -21, 1, 18, 0.6, 2, 1.6, 1);
  // Timos Meshy-Modelle: Zombie-Käfig und Laborregal (Diorama-Räume siehe unten)
  prop({ prop: 'meshy_zombie_containment_cage', x: -23, y: 0, z: 22, rotY: -Math.PI / 2, fit: [0, 2.6, 0], solid: true });
  prop({ prop: 'meshy_zombie_lab_rack', x: -20.45, y: 0, z: 29.5, rotY: -Math.PI / 2, fit: [0, 2.2, 0.6] });
  lamp(-35, H_BUERO - 0.3, 25);
  lamp(-25, H_BUERO - 0.3, 25);
  marker('wandkauf_sturmgewehr', -26, 0, 34.75, Math.PI);
  marker('station_werkstatt', -39.4, 0, 25, Math.PI / 2);
  marker('station_perk_packesel', -35, 0, 15.6, 0);
  marker('station_perk_kopfjaeger', -24, 0, 15.6, 0);

  // --- 4 Gießerei 1250 -------------------------------------------------------------
  const H_GIESS = 12;
  wall(mat.halle, 10, 15, 40, 15, H_GIESS);
  wall(mat.halle, 40, 15, 40, 45, H_GIESS, [
    { at: 25, kind: 'fenster', id: 'giesserei_1', inward: -Math.PI / 2, spawn: ['giesserei_1', 45, 25] },
    { at: 37, kind: 'fenster', id: 'giesserei_2', inward: -Math.PI / 2, spawn: ['giesserei_2', 45, 37] },
  ]);
  wall(mat.halle, 10, 45, 40, 45, H_GIESS, [{ at: 25, kind: 'tuer', zone: 'kesselhaus', cost: 1500 }]);
  roof('giesserei', 10, 15, 40, 45, H_GIESS);
  // Hochofen mit Abstich-Rinne
  const ofen = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.6, 10, 20), mat.huelle);
  prop({ prop: 'meshy_blast_furnace', x: 30, y: 0, z: 36, fit: [0, 11.5, 0], shadow: true });
  ofen.name = 'hochofen';
  ofen.position.set(30, 5, 36);
  ofen.castShadow = false;
  root.add(ofen);
  box('deko_ofenmaul', mat.lava, 30, 1, 32.95, 1.6, 1.2, 0.2, 1, false);
  box('giesspfanne', mat.huelle, 18, 1.2, 38, 2.4, 2.4, 2.4, 1.5, false);
  prop({ prop: 'meshy_foundry_ladle', x: 18, y: 0, z: 38, rotY: Math.PI / 2, fit: [0, 2.6, 0], shadow: true });
  box('laufsteg', mat.gitter, 25, 4.5, 20, 22, 0.2, 2, 2, false);
  for (const x of [15, 25, 35]) box(`laufsteg_stuetze_${x}`, mat.rost, x, 2.25, 20, 0.3, 4.5, 0.3, 1);
  for (const [i, x, z, r] of [[1, 30, 29.5, 1.3], [2, 23, 33, 1.0], [3, 34, 25, 1.1]] as const) {
    const lava = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), mat.lava);
    lava.name = `lava_${i}`;
    lava.position.set(x, 0.03, z);
    lava.scale.set(r, 1, r);
    root.add(lava);
    const glow = new THREE.PointLight(0xff5a14, 8, r * 7, 2);
    glow.userData.lavaLight = true;
    glow.name = `deko_glut_${i}`;
    glow.position.set(x, 0.8, z);
    root.add(glow);
  }
  for (const [x, z] of [[16, 22], [24, 42], [36, 20]] as const) lamp(x, H_GIESS - 1, z);
  marker('waffenkiste_giesserei', 37, 0, 41, -Math.PI / 2);
  marker('station_presse', 10.6, 0, 42, Math.PI / 2);

  // --- 5 Kesselhaus 1500 -------------------------------------------------------------
  const H_KESSEL = 5;
  wall(mat.mauer, 10, 60, 40, 60, H_KESSEL, [
    { at: 25, kind: 'offen', width: 4 },
    { at: 18, kind: 'fenster', id: 'kesselhaus_1', inward: Math.PI, spawn: ['kesselhaus_1', 18, 65] },
    { at: 32, kind: 'fenster', id: 'kesselhaus_2', inward: Math.PI, spawn: ['kesselhaus_2', 32, 65] },
  ]);
  wall(mat.mauer, 10, 45, 10, 60, H_KESSEL);
  wall(mat.mauer, 40, 45, 40, 60, H_KESSEL, [{ at: 51, kind: 'offen', width: 4 }]);
  roof('kesselhaus', 10, 45, 40, 60, H_KESSEL);
  for (const [i, x, z] of [[1, 16, 51], [2, 24, 54], [3, 33, 50]] as const) {
    const kessel = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 4.5, 16).rotateZ(Math.PI / 2), mat.huelle);
    prop({ prop: 'meshy_steam_boiler', x, y: 0, z, fit: [4.8, 0, 0], shadow: true });
    kessel.name = `kessel_${i}`;
    kessel.position.set(x, 1.4, z);
    kessel.castShadow = false;
    root.add(kessel);
  }
  box('rohr_oben', mat.rost, 25, 4.2, 57.5, 28, 0.5, 0.5, 1, false);
  box('rohr_quer', mat.rost, 28.5, 2.6, 51.5, 0.5, 0.5, 8, 1, false);
  lamp(18, H_KESSEL - 0.3, 52);
  lamp(32, H_KESSEL - 0.3, 55);
  marker('wandkauf_schlachtermesser', 10.25, 0, 56, Math.PI / 2);
  marker('station_perk_elementarschuss', 39.4, 0, 54, -Math.PI / 2);

  // --- 6 Verladebahnhof 1000 -----------------------------------------------------------
  wall(mat.mauer, 40, 15, 55, 15, 4);
  wall(mat.mauer, 55, -15, 55, 15, 4, [
    { at: -5, kind: 'fenster', id: 'bahnhof_1', inward: -Math.PI / 2, spawn: ['bahnhof_1', 60, -5] },
    { at: 8, kind: 'fenster', id: 'bahnhof_2', inward: -Math.PI / 2, spawn: ['bahnhof_2', 60, 8] },
  ]);
  wall(mat.mauer, 20, -15, 55, -15, 4, [
    { at: 28, kind: 'offen', width: 4 },
    { at: 40, kind: 'fenster', id: 'bahnhof_3', inward: 0, spawn: ['bahnhof_3', 40, -20] },
  ]);
  for (const z of [-6, 6]) {
    for (const dz of [-0.75, 0.75]) box(`deko_schiene_${z}_${dz}`, mat.schiene, 37.5, 0.08, z + dz, 35, 0.16, 0.12, 2, false);
    for (let x = 21; x < 55; x += 1.2) box(`deko_schwelle_${z}_${x.toFixed(1)}`, mat.holz, x, 0.04, z, 0.3, 0.08, 2.2, 1, false);
  }
  box('waggon_1', mat.huelle, 40, 2, -6, 12, 3, 2.9, 3, false);
  box('waggon_1_fahrwerk', mat.huelle, 40, 0.35, -6, 11, 0.7, 2.2, 1.5, false);
  prop({ prop: 'meshy_freight_boxcar', x: 40, y: 0, z: -6, fit: [12.5, 3.6, 2.9], stretch: true, shadow: true });
  box('waggon_2', mat.huelle, 30, 2, 6, 10, 3, 2.9, 3, false);
  box('waggon_2_fahrwerk', mat.huelle, 30, 0.35, 6, 9, 0.7, 2.2, 1.5, false);
  prop({ prop: 'meshy_open_wagon', x: 30, y: 0, z: 6, fit: [10.5, 2.8, 2.9], stretch: true, shadow: true });
  box('container_bahnhof', mat.huelle, 48, 1.3, 10.5, 6, 2.6, 2.4, 3, false);
  prop({ prop: 'meshy_reinforced_container', x: 48, y: 0, z: 10.5, rotY: Math.PI, fit: [6, 2.6, 2.4], stretch: true, shadow: true });
  prop({ prop: 'meshy_combat_hypercar', x: 40, y: 0, z: 11, rotY: 0.15, fit: [4.6, 0, 0], solid: true });
  crate('bahnhof_a', 26, -11, 1.2, 2);
  crate('bahnhof_b', 50, -1, 1.2, 1);
  marker('waffenkiste_bahnhof', 46, 0, -13.4, 0);
  marker('station_perk_ausdauer', 54.4, 0, 1, -Math.PI / 2);
  marker('station_perk_faustschlag', 30, 0, 14.4, Math.PI);

  // --- Diorama-Räume (Timos Meshy-Dioramen, 8 × 8 m, frei begehbar, Möbel als Deckung) [T 11.12.] -------
  const H_RAUM = 4;
  /** Raum x1…x2 / z1…z2 an einer bestehenden Wand (`offen`: die Seite mit dem Durchgang bleibt weg). */
  /** Tresorraum hinter Mikes Tresortür: Stahlwände, Goldbarren-Stapel und Geldpaletten (Deckung). */
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 0.9, roughness: 0.3, emissive: 0x3a2800 });
  const geld = new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.8 });
  const vaultRoom = (x1: number, z1: number, x2: number, z2: number) => {
    floor('raum_tresorraum', mat.gitter, x1, z1, x2, z2, 2);
    wall(mat.rost, x1, z2, x2, z2, H_RAUM);
    wall(mat.rost, x1, z1, x1, z2, H_RAUM);
    wall(mat.rost, x2, z1, x2, z2, H_RAUM);
    roof('raum_tresorraum', x1, z1, x2, z2, H_RAUM);
    lamp((x1 + x2) / 2, H_RAUM - 0.3, (z1 + z2) / 2);
    // Goldbarren auf zwei Tischen (ein InstancedMesh = ein Zeichenaufruf)
    const bar = new THREE.BoxGeometry(0.25, 0.09, 0.12);
    const tische = [[x1 + 1.6, z2 - 1.2], [x2 - 1.6, z2 - 1.2]] as const;
    const inst = new THREE.InstancedMesh(bar, gold, tische.length * 60);
    inst.name = 'deko_goldbarren';
    const mtx = new THREE.Matrix4();
    let k = 0;
    for (const [tx, tz] of tische) {
      box(`tresor_tisch_${tx}`, mat.rost, tx, 0.45, tz, 2.0, 0.9, 1.0, 1);
      for (let lage = 0; lage < 4; lage++) for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
        mtx.makeTranslation(tx - 0.6 + c * 0.3, 0.95 + lage * 0.09, tz - 0.25 + r * 0.16 + (lage % 2) * 0.04);
        inst.setMatrixAt(k++, mtx);
      }
    }
    inst.castShadow = true;
    root.add(inst);
    // Geldpaletten an der Seite
    for (const [i, gx, gz] of [[1, x1 + 1, z1 + 1.6], [2, x2 - 1, z1 + 1.6]] as const) box(`tresor_geld_${i}`, geld, gx, 0.6, gz, 1.2, 1.2, 1.0, 1);
    prop({ prop: 'wooden_military_crate', x: (x1 + x2) / 2 + 1.5, y: 0, z: z2 - 0.5, solid: true });
  };
  /** `hinten`: zusätzlicher Durchgang (x bzw. z, Breite) in der Wand gegenüber; `freiExtra`: weitere freie Gänge. */
  const dioramaRoom = (id: string, model: PropName, x1: number, z1: number, x2: number, z2: number, offen: 'n' | 's' | 'o' | 'w', rotY: number, sinkFrac: number,
    hinten?: { at: number; width: number }, freiExtra: [number, number, number, number][] = []) => {
    // freier Gang (2 m breit) vom Durchgang bis zur Raummitte
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const gang: [number, number, number, number] = offen === 's' ? [mx - 1, z1, mx + 1, mz] : offen === 'n' ? [mx - 1, mz, mx + 1, z2]
      : offen === 'w' ? [x1, mz - 1, mx, mz + 1] : [mx, mz - 1, x2, mz + 1];
    floor(`raum_${id}`, mat.hof, x1, z1, x2, z2, 3);
    const gegen = { s: 'n', n: 's', w: 'o', o: 'w' }[offen];
    const oe = (seite: string) => (hinten && seite === gegen ? [{ ...hinten, kind: 'offen' as const }] : []);
    if (offen !== 's') wall(mat.mauer, x1, z1, x2, z1, H_RAUM, oe('s'));
    if (offen !== 'n') wall(mat.mauer, x1, z2, x2, z2, H_RAUM, oe('n'));
    if (offen !== 'w') wall(mat.mauer, x1, z1, x1, z2, H_RAUM, oe('w'));
    if (offen !== 'o') wall(mat.mauer, x2, z1, x2, z2, H_RAUM, oe('o'));
    roof(`raum_${id}`, x1, z1, x2, z2, H_RAUM);
    lamp((x1 + x2) / 2, H_RAUM - 0.3, (z1 + z2) / 2);
    prop({ prop: model, x: (x1 + x2) / 2, y: 0, z: (z1 + z2) / 2, rotY, fit: [7.4, H_RAUM - 0.2, 7.4], sinkFrac, collide: true, clear: [gang, ...freiExtra], shadow: true });
  };
  dioramaRoom('hypercar', 'meshy_hypercar_workshop_diorama', 24, -23, 32, -15, 'n', 0, 0.105);
  dioramaRoom('wiesel', 'meshy_saschas_wiesel_diorama', -8, 40, 0, 48, 's', Math.PI, 0.2);
  // Mikes Raum: die runde Tresortür im Diorama (bei x ≈ −34,4) führt durch die Nordwand in den Tresorraum
  dioramaRoom('tresor', 'meshy_mikes_dream_vault_diorama', -38, 35, -30, 43, 's', Math.PI, 0.125, { at: -34.4, width: 2 }, [[-35.4, 38.5, -33.4, 43.3]]);
  vaultRoom(-38, 43, -31, 49);
  dioramaRoom('lounge', 'meshy_server_gaming_lounge', 40, 47, 48, 55, 'w', -Math.PI / 2, 0.15);
  // Marcos Lounge (Figuren im Regal umgefärbt: eigene Comic-/Anime-Helden statt Marvel/One Piece) [T 11.12.]
  dioramaRoom('marco', 'meshy_marcos_lounge_diorama', 21, 60, 29, 68, 's', Math.PI, 0.12);

  // Etwas mehr Grundlicht in den Hallen (Halbkugellicht kostet kaum Leistung)
  const fill = new THREE.HemisphereLight(0xd8d0c8, 0x403830, 0.9);
  fill.name = 'deko_fuelllicht';
  root.add(fill);

  addDressing(prop);
  root.userData.props = props;
  mergeStatic(root);
  return root;
}

/** Gescannte Ausstattung je Bereich (Poly Haven, CC0). Nur `solid` versperrt Wege. */
function addDressing(prop: (p: PropPlacement) => void) {
  const Q = Math.PI / 2;
  // Werkhof
  prop({ prop: 'covered_car', x: -4, y: 0, z: 9, rotY: 1.9, solid: true });
  prop({ prop: 'metal_trash_can', x: 15, y: 0, z: 14.3, rotY: Math.PI, solid: true });
  prop({ prop: 'concrete_road_barrier', x: 7.6, y: 0, z: -11.5, rotY: 0.05, solid: true });
  prop({ prop: 'concrete_road_barrier', x: 9.3, y: 0, z: -11.6, rotY: -0.1, solid: true });
  prop({ prop: 'concrete_road_barrier', x: -6.5, y: 0, z: 4, rotY: Q, solid: true });
  prop({ prop: 'barrel_01', x: -12.6, y: 0, z: -13.9, solid: true });
  prop({ prop: 'barrel_02', x: -12.0, y: 0, z: -13.3, rotY: 1, solid: true });
  prop({ prop: 'barrel_03', x: -12.8, y: 0, z: -12.7, rotY: 2, solid: true });
  prop({ prop: 'old_tyre', x: 19.6, y: 0.3, z: 11, rotY: Q });
  prop({ prop: 'old_tyre', x: 19.6, y: 0.3, z: 11.7, rotY: Q + 0.2 });
  prop({ prop: 'utility_box_01', x: -19.55, y: 0, z: 11, rotY: Q, solid: true });
  prop({ prop: 'power_box_01', x: 5, y: 1.3, z: -14.75 });
  prop({ prop: 'korean_fire_extinguisher_01', x: -13.2, y: 0, z: -7.9, rotY: Q });
  // Lagerhalle
  prop({ prop: 'wooden_crate_02', x: -17, y: 0, z: 38.5, rotY: Q, solid: true });
  prop({ prop: 'wooden_crate_02', x: -17, y: 0.46, z: 38.5, rotY: Q + 0.1 });
  prop({ prop: 'portable_generator', x: 7, y: 0, z: 25, rotY: -0.4, solid: true });
  prop({ prop: 'portable_welding_cart', x: 8.8, y: 0, z: 30, rotY: -Q, solid: true });
  prop({ prop: 'metal_tool_chest', x: -19.5, y: 0, z: 21, rotY: Q, solid: true });
  prop({ prop: 'cardboard_box_01', x: 4.5, y: 0, z: 18.5, rotY: 0.3 });
  prop({ prop: 'cardboard_box_01', x: 4.3, y: 0.34, z: 18.6, rotY: 0.9 });
  prop({ prop: 'metal_jerrycan', x: 3.4, y: 0, z: 18.2, rotY: 0.5 });
  prop({ prop: 'korean_fire_extinguisher_01', x: 9.6, y: 0, z: 24, rotY: -Q });
  // Verwaltung
  prop({ prop: 'korean_fire_extinguisher_01', x: -21, y: 0, z: 33.5, rotY: Math.PI });
  prop({ prop: 'exterior_aircon_unit', x: -40.35, y: 2.2, z: 25, rotY: -Q });
  prop({ prop: 'cardboard_box_01', x: -38.5, y: 0, z: 33.6 });
  // Gießerei
  prop({ prop: 'overhead_crane', x: 25, y: 9.55, z: 24.5, scale: 1.6, shadow: false });
  prop({ prop: 'barrel_01', x: 12, y: 0, z: 17, solid: true });
  prop({ prop: 'barrel_03', x: 12.6, y: 0, z: 17.6, rotY: 1.3, solid: true });
  prop({ prop: 'barrel_02', x: 11.8, y: 0, z: 18.2, rotY: 0.4, solid: true });
  prop({ prop: 'propane_tank', x: 38.5, y: 0, z: 16.5 });
  prop({ prop: 'propane_tank', x: 38.1, y: 0, z: 17.1, rotY: 1 });
  prop({ prop: 'portable_welding_cart', x: 20, y: 0, z: 43.8, rotY: Math.PI, solid: true });
  // Kesselhaus
  prop({ prop: 'metal_tool_chest', x: 39.5, y: 0, z: 48, rotY: -Q, solid: true });
  prop({ prop: 'portable_generator', x: 12.2, y: 0, z: 58.4, rotY: 0.3, solid: true });
  prop({ prop: 'metal_jerrycan', x: 13.4, y: 0, z: 59.1 });
  prop({ prop: 'power_box_01', x: 35, y: 1.4, z: 59.75, rotY: Math.PI });
  prop({ prop: 'power_box_01', x: 36, y: 1.4, z: 59.75, rotY: Math.PI });
  // Verladebahnhof
  prop({ prop: 'concrete_road_barrier', x: 36, y: 0, z: 0, solid: true });
  prop({ prop: 'concrete_road_barrier', x: 44, y: 0, z: 0.6, rotY: 0.15, solid: true });
  prop({ prop: 'barrel_02', x: 52, y: 0, z: 13.2, solid: true });
  prop({ prop: 'barrel_01', x: 52.6, y: 0, z: 12.5, rotY: 2, solid: true });
  prop({ prop: 'metal_trash_can', x: 24, y: 0, z: 14.3, rotY: Math.PI, solid: true });
  prop({ prop: 'old_tyre', x: 54.6, y: 0.3, z: -12, rotY: -Q });
}

/**
 * Leistung (Intel UHD): alle festen Teile und alle Deko-Teile mit gleichem Material und gleicher
 * Schatten-Einstellung zu je einem Mesh zusammenfassen – aus ein paar hundert Zeichenaufrufen werden
 * etwa 40. Türen, Sperren, Lava und Marker bleiben einzeln (sie werden zur Laufzeit gebraucht).
 */
function mergeStatic(root: THREE.Group) {
  root.updateMatrixWorld(true);
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; deko: boolean; cast: boolean; meshes: THREE.Mesh[] }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const n = m.name.toLowerCase();
    if (/^(zone_|sperre_|lava_|barrikade_|waffenkiste_)/.test(n)) return;
    const deko = n.startsWith('deko_');
    const key = `${deko ? 'deko' : 'fest'}|${m.material.uuid}|${m.castShadow}`;
    let g = groups.get(key);
    if (!g) { g = { mat: m.material, geos: [], deko, cast: m.castShadow, meshes: [] }; groups.set(key, g); }
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    geo.applyMatrix4(m.matrixWorld);
    g.geos.push(geo);
    g.meshes.push(m);
  });
  let i = 0;
  for (const g of groups.values()) {
    if (g.meshes.length < 2) { g.geos.forEach((x) => x.dispose()); continue; }
    const merged = mergeGeometries(g.geos, false);
    g.geos.forEach((x) => x.dispose());
    if (!merged) continue;
    for (const m of g.meshes) { m.removeFromParent(); m.geometry.dispose(); }
    const mesh = new THREE.Mesh(merged, g.mat);
    mesh.name = `${g.deko ? 'deko_' : ''}zusammen_${i++}`;
    mesh.castShadow = g.cast;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}
