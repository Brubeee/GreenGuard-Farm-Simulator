import make from './controller.mjs';
export const states = ['Stopped', 'Outbound', 'Gap out', 'Returning', 'Gap return', 'Row complete', 'Fault'];
export const rowX = (i) => (i - 3.5) * 0.75;
const keys =
  'state seq steering confidence green left right lcm rcm lage rage age gap passes line z0 z1 z2 ready link reqL reqR lat lon command camLine parsed turning'.split(
    ' ',
  );
const { cos, sin, atan2, abs, hypot } = Math;
export function pack(raw, buf) {
  for (let y = 0; y < 240; y++)
    for (let x = 0; x < 320; x++) {
      const i = ((239 - y) * 320 + x) * 4,
        j = (y * 320 + x) * 2;
      buf[j] = (raw[i] & 248) | (raw[i + 1] >> 5);
      buf[j + 1] = ((raw[i + 1] & 28) << 3) | (raw[i + 2] >> 3);
    }
}
export async function controller() {
  const m = await make(),
    ptr = m._boot(),
    buf = m.HEAPU8.subarray(ptr, ptr + 153600);
  function tick(t, l, r, image, stall) {
    if (image) pack(image, buf);
    const j = m._tick(t, l, r, +!!image, +!!stall) / 8,
      v = { t };
    keys.forEach((k, i) => (v[k] = m.HEAPF64[j + i]));
    v.packet = m.UTF8ToString(m._wire());
    return v;
  }
  return { tick, buf, command: m._command, gps: m._nmea, reference: m._reference };
}
export function pose(row) {
  return { x: rowX(row), z: 0.12, yaw: 0, vl: 0, vr: 0, rollL: 0, rollR: 0, dist: 0, slip: 0, speed: 0 };
}
function motor(p) {
  return !p ? 0 : (Math.sign(p) * 0.336 * (8 + (((abs(p) * 100) / 255 - 8) * 92) / 86)) / 100;
}
export function advance(p, v, bot, field, cfg, dt = 0.015) {
  const a = 1 - Math.exp(-dt / 0.083);
  p.vl += (motor(v.left) - p.vl) * a;
  p.vr += (motor(v.right) - p.vr) * a;
  p.rollL += (p.vl * dt) / bot.radius;
  p.rollR += (p.vr * dt) / bot.radius;
  p.slip = cfg.roughness * (0.035 + 0.02 * sin(p.z * 4)) + 0.025 * abs(p.vl - p.vr);
  p.speed = (p.vl + p.vr) * 0.5 * (1 - p.slip);
  let d = p.speed * dt,
    turn = ((p.vr - p.vl) * dt * (1 - p.slip)) / bot.track;
  p.x -= sin(p.yaw + turn / 2) * d;
  p.z -= cos(p.yaw + turn / 2) * d;
  p.yaw += turn;
  p.dist += abs(d);
}
export function align(p, b, f) {
  const c = cos(p.yaw),
    s = sin(p.yaw),
    w = b.track / 2,
    d = b.wheelbase / 2;
  const h = (x, z) => f.height(p.x + x * c + z * s, p.z - x * s + z * c);
  const fl = h(-w, -d),
    fr = h(w, -d),
    bl = h(-w, d),
    br = h(w, d);
  const roll = atan2(br - bl, b.track),
    pitch = atan2((fl + fr - bl - br) / 2, b.wheelbase);
  b.root.position.set(p.x, (fl + fr + bl + br) / 4, p.z);
  b.root.rotation.set(pitch, p.yaw, roll, 'YXZ');
  b.update(p.rollL, p.rollR, atan2(fr - fl, b.track) - roll);
}
export function echoes(p, plants) {
  const c = cos(p.yaw),
    s = sin(p.yaw);
  let l = Infinity,
    r = Infinity;
  for (const plant of plants) {
    const x = plant.x - p.x,
      z = plant.z - p.z;
    const lateral = c * x - s * z,
      range = abs(lateral) - 0.0906,
      offset = s * x + c * z + 0.07;
    if (range < 0.02 || range > 4.28 || abs(offset) > 0.025 + range * 0.23) continue;
    const d = hypot(range, offset) - 0.012;
    if (lateral < 0) l = Math.min(l, d);
    else r = Math.min(r, d);
  }
  return [l, r].map((m) => (isFinite(m) ? Math.round((m * 200) / 0.0343) : 0));
}
export const reason = (v) =>
  ({
    477: 'Camera guidance older than 350 ms',
    483: 'Sonar sample older than 500 ms',
    515: 'Path confidence below 300 / 1000',
    490: 'Turnaround pause',
    501: 'No echo and insufficient green',
    513: 'Steering from foliage balance',
    524: 'Corridor reacquired',
    531: 'Measuring blank gap',
    535: 'End detected · reversing',
    542: 'Both passes complete',
    455: v.link ? 'Waiting for Start' : 'Phone disconnected',
  })[v.line] || states[v.state];
