import type { Vec3 } from './vec3';

export interface MarkerNode {
  name: string;
  position: Vec3;
  rotationY: number;
  scale: Vec3;
}

export interface MapData {
  playerStarts: Vec3[];
  zombieSpawns: { pos: Vec3; zone: string }[];
  barricades: { id: string; pos: Vec3; rot: number }[];
  boxSpots: Vec3[];
  /** Zone je Kistenplatz (aus `waffenkiste_<zone>`, sonst die kostenlose Startzone). */
  boxSpotZones: string[];
  lava: { pos: Vec3; radius: number }[];
  zones: { id: string; cost: number }[];
  /** Gullydeckel: hier kommen Kriecher heraus (immer auf offener Straße). */
  gullies: Vec3[];
  /** Wandkäufe (Kreidezeichnung): `wandkauf_<gegenstand>`; rot = Blickrichtung der Wand (lokale +Z zeigt zum Spieler). */
  wallBuys: { item: string; pos: Vec3; rot: number }[];
  /** Munitionskisten: `munitionskiste_<nr>`. */
  ammoBoxes: { pos: Vec3; rot: number }[];
  /** Weitere Kaufstationen (Paket 2B): `station_<art>` (z. B. spezial, weste, presse, werkstatt). */
  stations: { kind: string; pos: Vec3; rot: number }[];
}

const copy = (v: Vec3): Vec3 => ({ x: v.x, y: v.y, z: v.z });

/**
 * Erkennt Spiel-Objekte einer Karte an ihren Namen (Groß-/Kleinschreibung egal):
 * spieler_start_*, zombie_spawn_<zone>_<nr>, barrikade_*, waffenkiste_*,
 * lava_* (Radius = scale.x), zone_<id>_<kosten>, gully_*, wandkauf_<gegenstand>, munitionskiste_*, station_<art>.
 * Blender-Endungen wie „.001“ werden abgeschnitten.
 */
export function parseMarkers(nodes: MarkerNode[]): MapData {
  const d: MapData = { playerStarts: [], zombieSpawns: [], barricades: [], boxSpots: [], boxSpotZones: [], lava: [], zones: [], gullies: [], wallBuys: [], ammoBoxes: [], stations: [] };
  const boxNames: string[] = [];

  for (const node of nodes) {
    const name = node.name.toLowerCase().replace(/\.\d+$/, '');
    if (name.startsWith('spieler_start_')) {
      d.playerStarts.push(copy(node.position));
    } else if (name.startsWith('zombie_spawn_')) {
      const rest = name.slice('zombie_spawn_'.length);
      const cut = rest.lastIndexOf('_');
      const zone = cut > 0 ? rest.slice(0, cut) : rest;
      if (zone) d.zombieSpawns.push({ pos: copy(node.position), zone });
    } else if (name.startsWith('barrikade_')) {
      d.barricades.push({ id: name, pos: copy(node.position), rot: node.rotationY });
    } else if (name.startsWith('waffenkiste_')) {
      d.boxSpots.push(copy(node.position));
      boxNames.push(name.slice('waffenkiste_'.length));
    } else if (name.startsWith('lava_')) {
      d.lava.push({ pos: copy(node.position), radius: node.scale.x });
    } else if (name.startsWith('wandkauf_')) {
      const item = name.slice('wandkauf_'.length).replace(/_\d+$/, '');
      if (item) d.wallBuys.push({ item, pos: copy(node.position), rot: node.rotationY });
    } else if (name.startsWith('munitionskiste_')) {
      d.ammoBoxes.push({ pos: copy(node.position), rot: node.rotationY });
    } else if (name.startsWith('station_')) {
      const kind = name.slice('station_'.length).replace(/_\d+$/, '');
      if (kind) d.stations.push({ kind, pos: copy(node.position), rot: node.rotationY });
    } else if (name.startsWith('gully_')) {
      d.gullies.push(copy(node.position));
    } else if (name.startsWith('zone_')) {
      const m = /^zone_(.+)_(\d+)$/.exec(name);
      if (m && !d.zones.some((z) => z.id === m[1])) d.zones.push({ id: m[1], cost: Number(m[2]) });
    }
  }

  if (d.playerStarts.length === 0) throw new Error('Karte hat keinen Spielerstart');
  const freeZone = d.zones.find((z) => z.cost === 0)?.id ?? 'strasse';
  d.boxSpotZones = boxNames.map((rest) => {
    const z = d.zones.find((zz) => rest === zz.id || rest.startsWith(zz.id + '_'));
    return z ? z.id : freeZone;
  });
  return d;
}
