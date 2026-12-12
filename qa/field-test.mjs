// Node geometry smoke check. Data URL redirects the browser import map to local files.
import * as T from '../web/vendor/three.module.js';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const text = readFileSync(new URL('../web/field.mjs', import.meta.url), 'utf8')
  .replace("'three'", JSON.stringify(new URL('../web/vendor/three.module.js', import.meta.url).href))
  .replace('import.meta.url', JSON.stringify(new URL('../web/field.mjs', import.meta.url).href));
const { createField } = await import('data:text/javascript;base64,' + Buffer.from(text).toString('base64'));
T.TextureLoader.prototype.load = () => new T.Texture();
for (const config of [
  {},
  { scenario: 'Disease survey' },
  { scenario: 'Disease survey', missing: 1 },
  { quality: 'low' },
  { missing: 0.55, quality: 'low' },
  { density: 1.5, height: 2 },
  { missing: 1 },
]) {
  const scene = new T.Scene();
  const env = createField(scene, config);
  if (config.scenario === 'Disease survey' && !config.missing) {
    assert.equal(env.sites.length, 48);
    assert.equal(new Set(env.sites.map((s) => s.id)).size, 48);
    for (let i = 0; i < 8; i++) {
      const lane = env.sites.filter((s) => s.row === i);
      assert.equal(lane.length, 6);
      assert.equal(new Set(lane.map((s) => s.condition)).size, 4);
      for (const s of lane) {
        assert.ok(env.plants.some((p) => p.site === s && p.plantRow === i - 3));
        assert.ok(Math.abs(s.z + 0.8 + 2 * lane.indexOf(s)) < 0.02);
      }
    }
  } else assert.equal(env.sites.length, 0);
  env.update(2.5, { x: 1, z: -1 });
  let tris = 0,
    calls = 0;
  scene.traverse((o) => {
    if (!o.geometry) return;
    const g = o.geometry;
    assert(g.attributes.position.array.every(Number.isFinite));
    if (g.index) assert(g.index.array.every((i) => i < g.attributes.position.count));
    tris += ((o.isInstancedMesh ? o.count : 1) * (g.index?.count ?? g.attributes.position.count)) / 3;
    calls++;
  });
  assert(env.plants.every((p) => Math.abs(p.x / 0.75 - Math.round(p.x / 0.75)) < 0.03));
  if (!Object.keys(config).length) assert.equal(env.plants.length, 1525);
  console.log({ config, plants: env.plants.length, tris, calls });
  const crop = scene.children[0].children.filter(
    (o) => o.isInstancedMesh && o.material.vertexColors && o.material.map,
  );
  for (const z of [0, -3, -6, -9, -12, -14]) {
    env.update(-z, { x: -0.375, z });
    assert.equal(
      crop.reduce((n, p) => n + p.count, 0),
      env.plants.length,
    );
    for (const p of crop) assert(p.instanceMatrix.array.slice(0, p.count * 16).every(Number.isFinite));
    assert(Number.isFinite(env.height(-0.375, z)));
  }
  env.dispose();
  assert.equal(scene.children.length, 0);
}
