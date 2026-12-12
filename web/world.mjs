import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import * as T from 'three';
import { createField } from './field.mjs';
import { controller, pose, align, advance, echoes } from './engine.mjs';
export function world(canvas, bot) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  const panorama = new HDRLoader().loadAsync('./assets/farm_field_2k.hdr').then((tex) => {
    tex.mapping = T.EquirectangularReflectionMapping;
    return tex;
  });
  scene.add(bot.root);
  function target(w, h) {
    return new T.WebGLRenderTarget(w, h, { colorSpace: T.SRGBColorSpace });
  }
  const ft = target(320, 240),
    pt = target(640, 360);
  const raw = new Uint8Array(320 * 240 * 4),
    side = new Uint8Array(640 * 360 * 4);
  function sensor(camera, rt, buf) {
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, buf);
    renderer.setRenderTarget(null);
    return buf;
  }
  const sim = {
    scene,
    bot,
    renderer,
    raw,
    side,
    phone: (macro = sim.nearSite(0.055)) => {
      const lens = bot.phone;
      lens.fov = macro ? 26 : 52;
      lens.updateProjectionMatrix();
      if (bot.screen) bot.screen.visible = false;
      const pixels = sensor(bot.phone, pt, side);
      if (bot.screen) {
        bot.screen.material.map = pt.texture;
        bot.screen.visible = true;
      }
      return pixels;
    },
    // Only the lens position and sightline determine which plot is in frame.
    nearSite(tolerance) {
      bot.phone.updateWorldMatrix(true, false);
      const q = new T.Vector3();
      return sim.sites.find((site) => {
        q.set(site.x - 0.17, 0.387, site.z).applyMatrix4(bot.phone.matrixWorldInverse);
        return q.z < -0.06 && q.z > -0.4 && Math.abs(q.x) < tolerance;
      });
    },
    front: () => sensor(bot.front, ft, raw),
    async reset(row, config) {
      if (config !== sim.cfg) {
        sim.field?.dispose();
        sim.cfg = config;
        const loaded = new Promise((resolve) => {
          T.DefaultLoadingManager.onLoad = resolve;
        });
        sim.field = createField(scene, config);
        await loaded;
        scene.background = scene.environment = await panorama;
        scene.environmentIntensity = 0.32;
        scene.backgroundIntensity = 0.85;
      }
      Object.assign(sim, {
        c: await controller(),
        p: pose(row),
        t: 0,
        row,
        v: null,
        route: [],
        drop: false,
        stall: false,
        history: [],
        next: 2,
        sites: sim.field.sites.filter((site) => site.row === row),
        sampled: new Set(),
        paused: false,
      });
      sim.sync();
      renderer.shadowMap.needsUpdate = true;
      for (let i = 0; i < 16; i++) sim.step();
    },
    sync() {
      align(sim.p, bot, sim.field);
      sim.field.update(sim.t / 1000, bot.root.position, sim.p.yaw);
    },
    step() {
      const { p, c, field, cfg } = sim;
      if (sim.v) advance(p, sim.v, bot, field, cfg);
      const t = (sim.t += 15),
        frame = t % 120 === 0;
      if (sim.interrupt && p.dist >= 1 && !sim.cut) {
        sim.drop = true;
        sim.cut = true;
      }
      if (t % 1005 === 15) c.gps(22.35 - p.z / 111320, 72.58 + p.x / 102960);
      if (t % 75 === 0) sim.echo = echoes(p, field.plants);
      let image = null;
      if (frame) {
        sim.sync();
        renderer.shadowMap.needsUpdate = true;
        if (!sim.drop) image = sim.front();
        const site = sim.nearSite(0.011);
        if (site && !sim.sampled.has(site.id) && p.dist > 0) {
          sim.sampled.add(site.id);
          sim.onPhoto?.(site);
        }
        if (p.dist >= sim.next) {
          sim.next += 2;
          sim.onPhoto?.();
        }
      }
      const prev = sim.v,
        v = (sim.v = c.tick(t, ...(sim.echo || [0, 0]), image, sim.stall));
      if (frame || prev?.state !== v.state || v.line !== prev?.line) {
        sim.onSample?.(v, p);
        const h = { ...v, ...p, raw: image ? raw.slice() : sim.history.at(-1)?.raw };
        sim.history.push(h);
        while (sim.history[0].t < t - 30000) sim.history.shift();
        if (!sim.route.length || p.dist - sim.route.at(-1).dist > 0.05) sim.route.push({ ...p });
        if (v.state === 6 && prev?.state !== 6) {
          sim.fault = h;
          sim.paused = true;
          sim.onFault?.(h);
        }
        if (v.state === 5 && prev?.state !== 5) {
          sim.paused = true;
          sim.complete = h;
        }
      }
      return v;
    },
    action(n) {
      sim.c.command(n);
      sim.step();
      sim.sync();
    },
    frame() {
      let n = 8 - (sim.t % 120) / 15;
      while (n-- > 0) {
        if (sim.step().state >= 5) break;
      }
      sim.sync();
    },
  };
  return sim;
}
export function draw(canvas, raw) {
  if (!raw) return;
  const { width: w, height: h } = canvas,
    ctx = canvas.getContext('2d'),
    img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) img.data.set(raw.subarray((h - y - 1) * w * 4, (h - y) * w * 4), y * w * 4);
  ctx.putImageData(img, 0, 0);
}
