import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
registerHooks({
  resolve(id, ctx, next) {
    if (id === 'three' || id.startsWith('three/addons/'))
      return {
        url: new URL('../web/vendor/' + (id === 'three' ? 'three.module.js' : id.slice(13)), import.meta.url)
          .href,
        shortCircuit: true,
      };
    return next(id, ctx);
  },
});
const { createRover } = await import('../web/rover.mjs');
const T = await import('three');
globalThis.ProgressEvent = class {
  constructor(type, e) {
    Object.assign(this, e);
  }
};
globalThis.fetch = async (req) => {
  const url = new URL(req.url);
  assert.equal(url.protocol, 'file:');
  return new Response(await readFile(url));
};
const rover = await createRover();
const { root, front, phone, track, wheelbase, radius } = rover;
root.updateMatrixWorld(true);
const components = new Set();
let count = 0,
  wheelCount = 0;
root.traverse((m) => {
  if (!m.isMesh) return;
  if (m.userData.cadName) count++;
  if (!m.visible) return;
  components.add(m.userData.part);
  if (m.name === 'Detail_wheels') {
    wheelCount++;
    const { x, y, z } = m.parent.getWorldPosition(new T.Vector3());
    assert.ok(
      Math.abs(Math.abs(x) - track / 2) < 0.0001 &&
        Math.abs(y - radius) < 0.0001 &&
        Math.abs(Math.abs(z) - wheelbase / 2) < 0.0001,
    );
  }
  assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
});
assert.equal(count, 57);
assert.equal(wheelCount, 4);
assert.equal(components.size, 6);
for (const [lens, axis] of [
  [front, new T.Vector3(0, 0, -1)],
  [phone, new T.Vector3(1, 0, 0)],
]) {
  const ray = new T.Raycaster(
    lens.getWorldPosition(new T.Vector3()),
    lens.getWorldDirection(new T.Vector3()),
  );
  assert.ok(ray.ray.direction.distanceTo(axis) < 0.0001);
  const hits = ray.intersectObject(root, true).filter((h) => h.object.visible);
  assert.equal(hits.length, 0);
}
rover.update(1, 2, 0.1);
root.updateMatrixWorld(true);
for (const m of root.getObjectsByProperty('name', 'Detail_wheels')) {
  const { x, y, z } = m.parent.getWorldPosition(new T.Vector3());
  assert.equal(m.parent.rotation.x, x < 0 ? -1 : -2);
  if (z < 0) assert.equal(y > radius, x > 0);
  else assert.equal(y, radius);
}
console.log(
  'Rover OK',
  count,
  'CAD objects, both optical axes clear, 4 wheel pivots, 6 pick targets.',
  new T.Box3().setFromObject(root).getSize(new T.Vector3()),
);
