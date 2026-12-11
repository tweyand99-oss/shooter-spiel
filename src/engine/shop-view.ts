import * as THREE from 'three';
import { loadFitted, type PropName } from './props';
import type { MapData } from '../logic/map-markers';
import { WALL_PRICES, type WallItem } from '../logic/shop';
import { WEAPON_NAMES } from '../logic/weapons';
import { PERKS, type PerkId } from '../logic/perks';
import { WEAPON_SHAPES } from './weapon-view';

/** Anzeige-Namen der Wandgegenstände. */
export function wallItemName(item: WallItem): string {
  return item === 'schlachtermesser' ? 'Schlachtermesser' : WEAPON_NAMES[item];
}

/**
 * Kreidezeichnung einer Wandwaffe (Paket 2A): Umriss aus den Platzhalter-Maßen, Name, Preis.
 * Eine kleine Canvas-Textur je Wandkauf (6 Stück) – kostet kaum Speicher.
 */
function chalkTexture(item: WallItem): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(240,240,230,0.92)';
  g.fillStyle = 'rgba(240,240,230,0.92)';
  g.lineWidth = 3;
  g.lineJoin = 'round';
  const midY = 52;
  if (item === 'schlachtermesser') {
    g.beginPath();
    g.moveTo(40, midY + 6); g.lineTo(150, midY + 6); g.lineTo(210, midY - 4); g.lineTo(150, midY - 12); g.lineTo(40, midY - 12);
    g.closePath(); g.stroke();
    g.strokeRect(10, midY - 14, 30, 22);
  } else {
    const s = WEAPON_SHAPES[item];
    const len = 60 + s.len * 180; // Lauflänge in Pixeln
    const x0 = 128 - len / 2;
    const h = 10 + s.h * 80;
    g.strokeRect(x0, midY - h / 2, len, h); // Gehäuse/Lauf
    g.beginPath(); g.moveTo(x0 + len * 0.62, midY + h / 2); g.lineTo(x0 + len * 0.66, midY + h / 2 + 24); g.lineTo(x0 + len * 0.74, midY + h / 2 + 24); g.lineTo(x0 + len * 0.72, midY + h / 2); g.stroke(); // Griff
    if (s.features.includes('magazin')) g.strokeRect(x0 + len * 0.42, midY + h / 2, 10, 20);
    if (s.features.includes('kolben')) { g.beginPath(); g.moveTo(x0 + len, midY - h / 2); g.lineTo(x0 + len + 26, midY - h / 2 + 4); g.lineTo(x0 + len + 26, midY + h / 2 + 12); g.lineTo(x0 + len, midY + h / 2); g.stroke(); }
    if (s.features.includes('trommel')) { g.beginPath(); g.arc(x0 + len * 0.6, midY, h * 0.7, 0, Math.PI * 2); g.stroke(); }
  }
  g.font = 'bold 20px "Comic Sans MS", "Segoe Print", cursive';
  g.textAlign = 'center';
  g.fillText(`${wallItemName(item)} – ${WALL_PRICES[item] ?? 0}`, 128, 116);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Baut Kreidezeichnungen und Munitionskisten in die Szene. Gibt die Gruppe zurück (Freigeben über `disposeShopView`). */
export function buildShopView(data: MapData): THREE.Group {
  const root = new THREE.Group();
  root.name = 'kaufstellen';
  const plane = new THREE.PlaneGeometry(1.6, 0.8);
  for (const w of data.wallBuys) {
    if (!(w.item in WALL_PRICES)) continue;
    const mat = new THREE.MeshBasicMaterial({ map: chalkTexture(w.item as WallItem), transparent: true, depthWrite: false });
    const m = new THREE.Mesh(plane, mat);
    m.name = `deko_wandkauf_${w.item}`;
    m.position.set(w.pos.x, 1.45, w.pos.z);
    m.rotation.y = w.rot;
    m.translateZ(0.02); // knapp vor die Wand
    root.add(m);
  }
  const crateGeo = new THREE.BoxGeometry(1.0, 0.55, 0.6);
  const crateMat = new THREE.MeshLambertMaterial({ color: 0x4a5a2a });
  const stripeGeo = new THREE.BoxGeometry(1.02, 0.1, 0.62);
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe8c23a });
  for (const [i, a] of data.ammoBoxes.entries()) {
    const g = new THREE.Group();
    g.name = `deko_munitionskiste_${i}`;
    g.position.set(a.pos.x, 0, a.pos.z);
    g.rotation.y = a.rot;
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.position.y = 0.275;
    crate.castShadow = true;
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.y = 0.4;
    g.add(crate, stripe);
    root.add(g);
  }
  for (const [i, st] of data.stations.entries()) {
    const look = STATION_LOOK[st.kind] ?? perkLook(st.kind);
    if (!look) continue;
    const g = new THREE.Group();
    g.name = `deko_station_${st.kind}_${i}`;
    g.position.set(st.pos.x, 0, st.pos.z);
    g.rotation.y = st.rot;
    const [w, h, d] = look.size;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: look.color }));
    body.position.set(0, h / 2, 0);
    body.castShadow = true;
    // leuchtender Streifen vorn (zeigt zum Spieler, lokale +Z)
    const glow = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.08, 0.02), new THREE.MeshBasicMaterial({ color: look.glow }));
    glow.name = `deko_station_${st.kind}_glut`;
    glow.position.set(0, h * 0.62, d / 2 + 0.011);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.28), new THREE.MeshBasicMaterial({ map: labelTexture(look.label, look.text), transparent: true }));
    sign.position.set(0, Math.max(h, 1.2) + 0.32, d / 2);
    g.add(body, glow, sign);
    root.add(g);
    // Timos Meshy-Modell statt Kasten, sobald geladen (Rückseite bleibt an der Wand, Leuchtstreifen vorn)
    if (look.model) {
      void loadFitted(look.model, look.modelSize ?? [w, h, d]).then((m) => {
        if (!m || !g.parent) return;
        const md = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
        m.position.z = -d / 2 + md.z / 2;
        g.add(m);
        body.visible = false;
        glow.position.set(0, Math.min(md.y * 0.08, 0.12), -d / 2 + md.z + 0.011);
        sign.position.set(0, Math.max(md.y, 1.2) + 0.32, -d / 2 + md.z);
      });
    }
  }
  return root;
}

/** Schild mit Kreideschrift für eine Station. */
function labelTexture(text: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(20,16,14,0.85)';
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.strokeRect(3, 3, 250, 58);
  g.fillStyle = color;
  g.font = 'bold 26px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Platzhalter je Station (Paket 2B): Maße, Farbe, Leuchtfarbe, Schild. */
type StationLook = {
  size: [number, number, number]; color: number; glow: number; label: string; text: string;
  /** Meshy-Modell (public/assets/modelle) und seine Zielmaße [Breite, Höhe, Tiefe] */
  model?: PropName; modelSize?: [number, number, number];
};
const STATION_LOOK: Record<string, StationLook> = {
  spezial: { size: [1.6, 1.5, 0.35], color: 0x2e2a26, glow: 0xff6a1a, label: 'Spezialwaffen', text: '#ffb07a', model: 'meshy_special_weapon_station', modelSize: [1.7, 1.75, 1.2] },
  weste: { size: [1.2, 1.7, 0.35], color: 0x26303a, glow: 0x4aa8ff, label: 'Westen', text: '#9cc7ff', model: 'meshy_armor_vest_station', modelSize: [1.7, 1.75, 1.0] },
  presse: { size: [1.3, 1.9, 1.0], color: 0x3a3330, glow: 0xff4a10, label: 'Schlackepresse', text: '#ff9a5a', model: 'meshy_slag_press', modelSize: [1.9, 2.3, 1.4] },
  werkstatt: { size: [1.7, 0.95, 0.75], color: 0x4a3626, glow: 0xffd34a, label: 'Waffen-Werkstatt', text: '#ffd34a', model: 'meshy_workbench', modelSize: [1.9, 1.2, 1.8] },
};

/** Serum-Automat (Paket 4): hoher Kasten in der Farbe des Perks. */
function perkLook(kind: string): StationLook | undefined {
  if (!kind.startsWith('perk_')) return undefined;
  const info = PERKS[kind.slice(5) as PerkId];
  if (!info) return undefined;
  const c = new THREE.Color(info.color);
  return { size: [0.9, 2.0, 0.7], color: c.clone().multiplyScalar(0.45).getHex(), glow: c.getHex(), label: info.name, text: info.color, model: 'meshy_perk_vending_machine', modelSize: [0.9, 2.0, 0.85] };
}

export function disposeShopView(root: THREE.Group) {
  root.removeFromParent();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.dispose();
  });
}

