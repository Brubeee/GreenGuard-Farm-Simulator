import assert from 'node:assert/strict';
import { controller } from '../web/engine.mjs';
const pixels = (left, right) => {
  let a = new Uint8Array(320 * 240 * 4);
  for (let i = 0; i < a.length; i += 4) {
    let x = (i / 4) % 320;
    if (x < left || x >= 320 - right) a[i + 1] = 150;
  }
  return a;
};
const straight = pixels(99, 99),
  empty = pixels(0, 0);
let c, t, v;
function run(ms, image = straight, echo = 1650, stall = false) {
  for (let i = 0; i < ms; i += 15) {
    t += 15;
    v = c.tick(t, echo, echo, t % 120 ? null : image, stall);
    if (image && !(t % 120)) assert(c.reference(), 'vision mismatch');
  }
}
async function setup() {
  c = await controller();
  t = 0;
  c.gps(22.9, 72.63);
  run(240);
  assert(v.ready && v.link);
  c.command(1);
  run(120);
  assert.equal(v.state, 1);
  assert(v.left > 0 && v.right > 0);
  assert(Math.abs(v.lat - 22.9) < 1e-6);
}
await setup();
run(120, pixels(110, 60));
assert(v.left > v.right);
run(120, pixels(60, 110));
assert(v.left < v.right);
run(360, empty, 0);
assert.equal(v.state, 2);
run(480);
assert.equal(v.state, 1);
run(19800, empty, 0);
assert.equal(v.state, 3);
run(1200);
assert(v.left < 0);
run(20160, empty, 0);
assert.equal(v.state, 5);
assert.equal(v.passes, 2);
for (let [action, line] of [
  ['stale', 477],
  ['sonar', 483],
  ['vision', 515],
  ['stop', 455],
  ['disconnect', 455],
]) {
  await setup();
  if (action == 'stop') c.command(2);
  if (action == 'disconnect') c.command(3);
  run(720, action == 'stale' ? null : action == 'vision' ? empty : straight, 1650, action == 'sonar');
  assert.equal(v.line, line);
  assert.equal(v.left, 0);
  assert.equal(v.right, 0);
  if (line !== 455) {
    c.command(2);
    run(120);
    c.command(1);
    run(120);
    assert.equal(v.state, 6);
  }
  console.log(action, 'PASS', line);
}
console.log('PASS real RGB565 comparisons, steering, GPS, gap recovery, reverse, completion, latched faults');
