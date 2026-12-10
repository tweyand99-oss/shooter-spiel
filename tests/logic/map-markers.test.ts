import { test, expect } from 'vitest';
import { parseMarkers } from '../../src/logic/map-markers';

const n = (name: string, x = 0, y = 0, z = 0, sx = 1) => ({
  name, position: { x, y, z }, rotationY: 0, scale: { x: sx, y: 1, z: sx },
});

const base = [n('spieler_start_1', 1, 0, 2)];

test('erkennt Zombie-Spawn mit Zone (Groß-/Kleinschreibung egal)', () => {
  const d = parseMarkers([...base, n('Zombie_Spawn_strasse_01', 5, 0, 5)]);
  expect(d.zombieSpawns).toEqual([{ pos: { x: 5, y: 0, z: 5 }, zone: 'strasse' }]);
});

test('Zonennamen dürfen Unterstriche enthalten', () => {
  const d = parseMarkers([...base, n('zombie_spawn_haus_links_02')]);
  expect(d.zombieSpawns[0].zone).toBe('haus_links');
});

test('zone_haus_links_750 ergibt Kosten 750', () => {
  const d = parseMarkers([...base, n('zone_haus_links_750')]);
  expect(d.zones).toEqual([{ id: 'haus_links', cost: 750 }]);
});

test('Barrikaden, Kistenplätze, Lava (Radius = scale.x)', () => {
  const d = parseMarkers([...base, n('barrikade_hl_1', 1, 0, 1), n('waffenkiste_a', 2, 0, 2), n('lava_1', 3, 0, 3, 1.5)]);
  expect(d.barricades).toEqual([{ id: 'barrikade_hl_1', pos: { x: 1, y: 0, z: 1 }, rot: 0 }]);
  expect(d.boxSpots).toEqual([{ x: 2, y: 0, z: 2 }]);
  expect(d.lava).toEqual([{ pos: { x: 3, y: 0, z: 3 }, radius: 1.5 }]);
});

test('Blender-Duplikat-Endungen (.001) werden toleriert', () => {
  const d = parseMarkers([...base, n('waffenkiste_b.001', 4, 0, 4)]);
  expect(d.boxSpots).toHaveLength(1);
});

test('unbekannte Namen werden ignoriert', () => {
  const d = parseMarkers([...base, n('Haus_Wand'), n('Cube.003')]);
  expect(d.zombieSpawns).toHaveLength(0);
  expect(d.barricades).toHaveLength(0);
  expect(d.playerStarts).toHaveLength(1);
});

test('Karte ohne Spielerstart wirft einen Fehler', () => {
  expect(() => parseMarkers([n('zombie_spawn_strasse_1')])).toThrow('Karte hat keinen Spielerstart');
});

test('Prüfung #5: Kistenplätze kennen ihre Zone', () => {
  const d = parseMarkers([...base, n('zone_strasse_0'), n('zone_haus_links_750'), n('waffenkiste_haus_links'), n('waffenkiste_strasse'), n('waffenkiste_x')]);
  expect(d.boxSpotZones).toEqual(['haus_links', 'strasse', 'strasse']);
});

test('erkennt gully_* als Kriecher-Spawns', () => {
  const d = parseMarkers([n('spieler_start_1'), n('gully_1', -8, 0, 1), n('Gully_2.001', 6, 0, 1)]);
  expect(d.gullies).toEqual([{ x: -8, y: 0, z: 1 }, { x: 6, y: 0, z: 1 }]);
});

test('Paket 2: Wandkäufe, Munitionskisten und Stationen', () => {
  const d = parseMarkers([n('spieler_start_1'), n('Wandkauf_SMG', 1, 0, 2), n('wandkauf_schlachtermesser_2.001'), n('munitionskiste_1', 3, 0, 3), n('station_presse')]);
  expect(d.wallBuys.map((w) => w.item)).toEqual(['smg', 'schlachtermesser']);
  expect(d.wallBuys[0].pos).toEqual({ x: 1, y: 0, z: 2 });
  expect(d.ammoBoxes).toHaveLength(1);
  expect(d.stations.map((s) => s.kind)).toEqual(['presse']);
});
