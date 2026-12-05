// Entfernt Dreiecke, von denen aus kein Strahl ins Freie kommt (z. B. Haut unter Kleidung).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
const [inp, out, nRays = '26'] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const pos = prim.getAttribute('POSITION').getArray();
const idxAcc = prim.getIndices();
const idx = idxAcc.getArray();
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geo.setIndex(new THREE.BufferAttribute(idx, 1));
const bvh = new MeshBVH(geo);
// gleichmäßig verteilte Richtungen (Fibonacci-Kugel)
const N = Number(nRays), dirs = [];
for (let i = 0; i < N; i++) { const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), t = i * Math.PI * (3 - Math.sqrt(5)); dirs.push(new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r)); }
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3();
const ray = new THREE.Ray();
const keep = [];
const tris = idx.length / 3;
let hidden = 0;
const t0 = Date.now();
for (let f = 0; f < tris; f++) {
  a.fromArray(pos, idx[f * 3] * 3); b.fromArray(pos, idx[f * 3 + 1] * 3); c.fromArray(pos, idx[f * 3 + 2] * 3);
  n.subVectors(b, a).cross(o.subVectors(c, a)).normalize();
  const center = o.copy(a).add(b).add(c).multiplyScalar(1 / 3);
  let visible = false;
  // zuerst entlang der Flächennormalen (beide Seiten), dann die Kugel
  const tryDir = (d, sign) => {
    ray.origin.copy(center).addScaledVector(d, 1e-4 * sign);
    ray.direction.copy(d).multiplyScalar(sign);
    return bvh.raycastFirst(ray, THREE.DoubleSide) === null;
  };
  if (tryDir(n, 1) || tryDir(n, -1)) visible = true;
  for (let i = 0; !visible && i < N; i++) if (tryDir(dirs[i], 1)) visible = true;
  if (visible) keep.push(idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2]); else hidden++;
  if (f % 200000 === 0) console.error(`${f}/${tris} verdeckt ${hidden} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
idxAcc.setArray(new Uint32Array(keep));
await doc.transform(prune());
await io.write(out, doc);
console.log(`entfernt ${hidden} von ${tris} Dreiecken`);
