// Entfernt Dreiecke, deren Mittelpunkt in einem Bereich liegt (Anteile der Figurengröße: x > minX, y < maxY).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const [inp, out, fx, fy] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const pos = prim.getAttribute('POSITION').getArray();
const idx = prim.getIndices().getArray();
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (let i = 0; i < pos.length; i += 3) { minX = Math.min(minX, pos[i]); maxX = Math.max(maxX, pos[i]); minY = Math.min(minY, pos[i + 1]); maxY = Math.max(maxY, pos[i + 1]); }
const keep = []; let removed = 0;
for (let f = 0; f < idx.length; f += 3) {
  let x = 0, y = 0; for (let k = 0; k < 3; k++) { x += pos[idx[f + k] * 3]; y += pos[idx[f + k] * 3 + 1]; }
  const cx = (x / 3 - minX) / (maxX - minX), cy = (y / 3 - minY) / (maxY - minY);
  if (cx > Number(fx) && cy < Number(fy)) { removed++; continue; }
  keep.push(idx[f], idx[f + 1], idx[f + 2]);
}
prim.getIndices().setArray(new Uint32Array(keep));
await doc.transform(prune());
await io.write(out, doc);
console.log(`entfernt ${removed} Dreiecke`);
