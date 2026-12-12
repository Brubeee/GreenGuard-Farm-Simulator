import * as T from 'three';
import { survey } from './survey.mjs';
import { createRover } from './rover.mjs';
import { world, draw } from './world.mjs';
import { states, reason, rowX } from './engine.mjs';
import { classifySelectedPlant } from './phone-trace.mjs';
import { inspector } from './inspect.mjs';
const $ = (id) => document.getElementById(id),
  icons = () => lucide.createIcons(),
  el = $('stage'),
  loading = $('loading');
const { cos, sin, PI, min, max } = Math,
  clamp = (v, a, b) => max(a, min(b, v));
const num = (n) => String(n).padStart(2, '0');
const cfg = {
  sun: 40,
  density: 1,
  height: 1.35,
  missing: 0,
  roughness: 0.25,
  quality: 'high',
  pitch: 7,
  fov: 75,
  scenario: 'Disease survey',
};
let sim,
  cam,
  bot,
  ui,
  view = 'follow',
  panel = '',
  busy = true,
  mask = false,
  photos = [],
  clock = 0,
  toastId,
  zoom = 1,
  angle = -0.53,
  elev = 0.32,
  farmX = 0,
  farmZ = -5.2,
  drag,
  initial,
  showHint = true;
const vec = (...a) => new T.Vector3(...a),
  ray = new T.Raycaster(),
  cursor = new T.Vector2(),
  ground = new T.Plane(vec(0, 1, 0), 0);
const on = (id, handler) => ($(id).onclick = handler);
function notice(msg) {
  clearTimeout(toastId);
  $('notice').textContent = msg;
  $('notice').hidden = false;
  toastId = setTimeout(() => ($('notice').hidden = true), 3000);
}
function center() {
  zoom = 1;
  angle = -0.53;
  elev = 0.32;
  farmX = 0;
  farmZ = -5.2;
}
function openPanel(name, part) {
  panel = name;
  document.body.classList.toggle('side', !!name);
  $('inspector').hidden = !name;
  if (name) ui.open(name, part);
  $('hint').hidden = !!name || !showHint;
}
function mode(name, part) {
  if (busy) return;
  if ((name === 'farm') !== (view === 'farm')) center();
  view = name;
  document.body.dataset.view = view;
  for (const b of document.querySelectorAll('nav button'))
    b.classList.toggle('selected', b.dataset.view === view);
  openPanel(['sensors', 'code'].includes(view) ? view : '', part);
  $('mapHint').textContent = active()
    ? 'Live route · Stop before changing lanes'
    : 'Select a lane to place GreenGuard';
  if (view === 'farm') markers();
  else $('laneLayer').replaceChildren();
}
async function reset(row = sim.row, config = sim.cfg) {
  if (busy && sim.cfg) return;
  busy = true;
  loading.hidden = false;
  bot.front.fov = config.fov;
  bot.front.rotation.x = (config.pitch * PI) / 180;
  bot.front.updateProjectionMatrix();
  clock = 0;
  sim.fault = null;
  sim.complete = null;
  sim.started = 0;
  sim.cut = false;
  sim.interrupt = config.scenario === 'Sensor interruption';
  sim.onSample = null;
  await sim.reset(row, config);
  sim.book.begin();
  updateScan();
  sim.onSample = sim.book.observe;
  busy = false;
  loading.hidden = true;
  center();
  mode('follow');
  refresh(true);
}
function caption(ph) {
  return (
    ph.label.replace('Cercospora / gray', 'Gray') +
    (ph.modelScore == null ? '' : ' · ' + (ph.modelScore * 100).toFixed(1) + '%')
  );
}
const distance = (site) => (-site.z).toFixed(2) + ' m';
const tone = (ph) => (ph.modelScore == null ? 'unknown' : ph.label === 'Healthy' ? 'healthy' : 'symptom');
function updateScan() {
  const current = sim.book.runs.at(-1).id;
  const ph = photos.findLast((p) => p.run === current && p.site);
  const card = $('lastScan');
  card.className = 'panel ' + (ph ? tone(ph) : 'unknown');
  card.hidden = !ph && !sim.sites.length && sim.modelOK;
  $('scanThumb').hidden = !ph;
  $('scanTitle').textContent =
    !sim.modelOK && !ph
      ? 'VIEW RECORDED SURVEY ↗'
      : ph
        ? 'PHONE AI  /  ROW ' + num(ph.row + 1) + '  /  ' + distance(ph.site)
        : 'DISEASE SURVEY';
  $('scanText').textContent = ph
    ? caption(ph)
    : sim.modelOK
      ? sim.sites.length + ' plots · Start row to scan'
      : 'Live AI needs local ONNX weights';
  if (ph) $('scanThumb').src = ph.url;
  card.onclick = () =>
    !sim.modelOK && !ph
      ? window.open('./recorded/index.html', '_blank', 'noopener')
      : ph
        ? openPanel('photos', ph)
        : openPanel('help');
}
function markers() {
  const layer = $('laneLayer');
  layer.replaceChildren();
  function add(pos, label, style, fn, title) {
    const b = document.createElement('button');
    b.className = style;
    b.textContent = label;
    b.onclick = fn;
    b.title = title;
    b.point = pos;
    layer.append(b);
  }
  for (let i = 0; i < 8; i++)
    add(
      vec(rowX(i), 0.07, 0.84),
      num(i + 1),
      i === sim.row ? 'current' : '',
      () => choose(i),
      'Select row ' + (i + 1),
    );
  const sites = new Map();
  for (const ph of photos) {
    if (ph.site) {
      sites.set(ph.site.id, ph);
      continue;
    }
    add(
      vec(ph.x, 0.18, ph.z),
      '●',
      'pin snapshot',
      () => openPanel('photos', ph),
      'Row ' + num(ph.row + 1) + ' · ' + ph.label,
    );
  }
  const list = $('plotList');
  list.replaceChildren();
  const focused = [...sites.values()].filter((ph) => ph.row === sim.row).sort((a, b) => b.site.z - a.site.z);
  $('plotLog').hidden = !focused.length && !sim.sites.length;
  $('plotRow').textContent = 'Row ' + num(sim.row + 1) + ' · ' + focused.length + ' scanned';
  for (const ph of sites.values()) {
    const s = ph.site,
      label = caption(ph),
      open = () => openPanel('photos', ph);
    add(
      vec(s.x, 0.18, s.z),
      '',
      'pin finding ' + tone(ph),
      open,
      'Row ' + num(ph.row + 1) + ' · ' + distance(s) + ' · ' + label,
    );
    const pin = layer.lastElementChild;
    pin.setAttribute('aria-label', pin.title);
    if (ph.row !== sim.row) continue;
    const tag = document.createElement('span');
    tag.textContent = distance(s) + '   ' + label;
    pin.append(tag);
  }
  for (const ph of focused) {
    const b = document.createElement('button');
    b.className = tone(ph);
    const pic = document.createElement('img');
    pic.src = ph.url;
    pic.alt = '';
    const desc = document.createElement('div');
    desc.textContent = caption(ph);
    const line = document.createElement('small');
    line.textContent =
      distance(ph.site) + ' · ' + (ph.modelScore == null ? 'No maize result' : 'Model score');
    desc.prepend(line);
    b.append(pic, desc);
    b.onclick = () => openPanel('photos', ph);
    list.append(b);
  }
  if (!focused.length) list.textContent = 'Start a row to map phone readings at each sample plant.';
}
function choose(row) {
  if (active()) return notice('Stop the current pass before moving to another lane.');
  reset(row);
}
const active = () => sim.v.state > 0 && sim.v.state < 5;
function point(e) {
  cursor.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(cursor, cam);
}
function pick(e) {
  point(e);
  if (view === 'farm') {
    if (panel) return;
    const p = ray.ray.intersectPlane(ground, vec());
    if (!p) return;
    const i = Math.round(p.x / 0.75 + 3.5);
    if (i >= 0 && i < 8 && p.z >= -12.6 && p.z < 0.6) choose(i);
  } else {
    const hit = ray.intersectObject(bot.root, true).find((h) => h.object.visible && h.object.userData.part);
    if (hit) mode('sensors', hit.object.userData.part);
  }
}
function controls() {
  document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => mode(b.dataset.view)));
  on('fieldLog', () => {
    mode('follow');
    openPanel('log');
  });
  on('openLog', () => $('fieldLog').click());
  on('choose', () => mode('farm'));
  on('recenter', center);
  on('zoomIn', () => (zoom = max(0.56, zoom * 0.85)));
  on('zoomOut', () => (zoom = min(2.2, zoom * 1.18)));
  on('start', () => {
    if (!sim.v.ready || active() || sim.v.state === 6) return;
    sim.paused = false;
    sim.action(1);
    if (!active()) return notice('Start rejected by firmware');
    sim.started = sim.t;
    sim.next = sim.p.dist + 2;
    showHint = false;
    $('hint').hidden = true;
    if (view === 'farm') mode('follow');
    sim.complete = null;
    refresh(true);
  });
  on('stop', () => {
    sim.action(2);
    $('mapHint').textContent = 'Select a lane to place GreenGuard';
    refresh(true);
  });
  on('pause', () => {
    sim.paused = !sim.paused;
    ui.live();
    refresh(true);
  });
  on('step', () => {
    sim.paused = true;
    ui.live();
    sim.frame();
    refresh(true);
  });
  on('restart', () => reset());
  on('capture', () => capture(false));
  on('status', () => mode('code', 'esp'));
  on('alert', () => {
    mode('code', 'esp');
    ui.fault();
  });
  on('gallery', () => {
    if (view === 'sensors' || view === 'code') mode('follow');
    openPanel('photos');
  });
  on('tune', () => {
    if (view === 'sensors' || view === 'code') mode('follow');
    openPanel('settings');
  });
  on('help', () => openPanel('help'));
  on('mask', (e) => {
    e.stopPropagation();
    mask = !mask;
    $('mask').textContent = mask ? 'MASK' : 'RGB';
    frontDraw(sim.raw);
  });
  on('frontFeed', () => mode('sensors', 'front'));
  on('phoneFeed', () => mode('sensors', 'phone'));
  el.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY, angle, elev, farmX, farmZ];
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (!drag) return;
    let dx = e.clientX - drag[0],
      dy = e.clientY - drag[1];
    if (view === 'farm') {
      farmX = clamp(drag[4] - dx * 0.014 * zoom, -6, 6);
      farmZ = clamp(drag[5] - dy * 0.014 * zoom, -13, 1);
    } else {
      angle = drag[2] - dx * 0.007;
      elev = clamp(drag[3] + dy * 0.006, -0.09, 1.53);
    }
  };
  el.onpointerup = (e) => {
    if (drag && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 5) pick(e);
    drag = null;
  };
  el.onpointercancel = () => (drag = null);
  el.onwheel = (e) => (zoom = clamp(zoom * Math.exp(e.deltaY * 0.001), 0.48, 2.4));
  addEventListener('keydown', (e) => {
    if (e.target.matches('select,input,textarea') || e.repeat) return;
    if (e.key === 'Escape') {
      mode(view === 'farm' ? 'farm' : 'follow');
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      $('pause').click();
    }
    if (e.code === 'KeyC') $('capture').click();
    if (e.key === '.') $('step').click();
  });
}
function frontDraw(raw) {
  draw($('front'), raw);
  if (!mask || !raw) return;
  const ctx = $('front').getContext('2d'),
    im = ctx.getImageData(0, 0, 320, 240),
    d = im.data;
  for (let y = 100; y < 225; y += 2)
    for (let x = 26; x < 294; x += 2) {
      let i = (y * 320 + x) * 4,
        r = Math.floor(((d[i] >> 3) * 255) / 31),
        g = Math.floor(((d[i + 1] >> 2) * 255) / 63),
        b = Math.floor(((d[i + 2] >> 3) * 255) / 31);
      if (g > 38 && g > r * 1.12 && g > b * 1.05) {
        d[i] = 100;
        d[i + 1] = 255;
        d[i + 2] = 60;
      }
    }
  ctx.putImageData(im, 0, 0);
  ctx.strokeStyle = '#fffeef';
  ctx.strokeRect(26, 100, 268, 125);
  for (let x of [121, 199]) ctx.fillRect(x, 100, 1, 125);
}
async function capture(auto, site = null) {
  if (busy) return;
  sim.sync();
  draw($('phone'), sim.phone());
  const ph = {
    site,
    fov: bot.phone.fov,
    row: sim.row,
    x: sim.p.x,
    z: sim.p.z,
    t: sim.t,
    label: 'Analyzing…',
    url: $('phone').toDataURL('image/jpeg', 0.94),
    auto,
  };
  sim.book.annotate(ph);
  photos.push(ph);
  $('count').textContent = photos.length;
  if (view === 'farm') markers();
  if (!auto) notice('Saved side camera photo · Row ' + num(ph.row + 1));
  updateScan();
  ui.photosChanged();
  try {
    if (!sim.modelOK) throw Error('Local ONNX file missing or hash mismatch');
    const photoBlob = await fetch(ph.url).then((r) => r.blob());
    const result = await classifySelectedPlant({ photoBlob, plantId: 'maize' });
    ph.label = result.classLabel;
    ph.confidence = result.confidence;
    ph.modelScore = result.modelScore;
  } catch (e) {
    ph.label = e.message.startsWith('No Maize') ? 'Crop mismatch' : 'Model unavailable';
    ph.error = e.message;
  }
  updateScan();
  ui.photosChanged();
  if (view === 'farm') markers();
}
function refresh(force = false) {
  const v = sim.v,
    p = sim.p,
    running = active(),
    ready = v.ready && !running && v.state === 0;
  $('status').textContent =
    v.state === 6
      ? 'Fault'
      : v.state === 5
        ? 'Complete'
        : sim.paused
          ? 'Paused'
          : ready
            ? 'Ready'
            : states[v.state];
  $('status').classList.toggle('red', v.state === 6);
  $('rowName').textContent = 'Row ' + num(sim.row + 1);
  $('start').disabled = running || !v.ready || v.state >= 5;
  $('stop').disabled = !running;
  if ($('pause').dataset.p !== String(sim.paused)) {
    $('pause').dataset.p = String(sim.paused);
    $('pause').innerHTML = '<i data-lucide="' + (sim.paused ? 'play' : 'pause') + '"></i>';
    $('pause').title = sim.paused ? 'Resume clock' : 'Pause simulation';
    icons();
  }
  if (view === 'farm')
    $('mapHint').textContent = running
      ? 'Live route · Stop before changing lanes'
      : 'Select a lane to place GreenGuard';
  $('progress').style.width = clamp((-p.z / 12) * 100, 0, 100) + '%';
  $('meters').textContent =
    -p.z > 12 ? 'Headland +' + (-p.z - 12).toFixed(2) + ' m' : max(0, -p.z).toFixed(2) + ' / 12 m';
  let t = sim.started ? Math.floor((sim.t - sim.started) / 1000) : 0;
  $('clock').textContent = num(Math.floor(t / 60)) + ':' + num(t % 60);
  $('confidence').textContent = (v.confidence / 10).toFixed(1) + '%';
  $('alert').hidden = !sim.fault;
  document.body.classList.toggle('hasResult', !!(sim.fault || sim.complete));
  $('alert').textContent = 'Fault · ' + reason(sim.fault || v) + '  →';
  if (!sim.fault && sim.v.state === 0 && !sim.v.ready) {
    $('alert').hidden = false;
    $('alert').textContent =
      (!sim.v.link
        ? 'Phone disconnected'
        : sim.v.age > 350
          ? 'Waiting for fresh guidance'
          : sim.v.confidence < 300
            ? 'Insufficient camera confidence'
            : 'Waiting for sonar') + ' · Inspect →';
  }
  if (sim.complete) {
    $('alert').hidden = false;
    $('alert').textContent =
      'Firmware complete · ' + Math.abs(sim.complete.z - 0.12).toFixed(2) + ' m from start · Review →';
  }
  if (!panel || view === 'sensors') frontDraw(sim.raw);
  if (view === 'sensors' || force) {
    draw($('phone'), sim.phone());
    sim.book.preview();
  }
  sim.book.update();
  if (panel) ui.update();
}
function mapPath() {
  const overlay = $('route');
  overlay.hidden = view !== 'farm';
  if (overlay.hidden) return;
  const g = overlay.getContext('2d');
  if (overlay.width !== innerWidth || overlay.height !== innerHeight) {
    overlay.width = innerWidth;
    overlay.height = innerHeight;
  }
  g.clearRect(0, 0, innerWidth, innerHeight);
  const xy = (x, z) => {
    let v = vec(x, 0.18, z).project(cam);
    return [(v.x + 1) * innerWidth * 0.5, (1 - v.y) * innerHeight * 0.5];
  };
  for (let i = 0; i < 8; i++) {
    const focus = i === sim.row;
    const x = rowX(i);
    g.beginPath();
    g.moveTo(...xy(x, 0));
    g.lineTo(...xy(x, -12));
    g.strokeStyle = focus ? '#e7ffae' : '#ffffffe0';
    g.lineWidth = focus ? 2 : 1;
    g.setLineDash([5, 7]);
    g.stroke();
  }
  g.setLineDash([]);
  g.strokeStyle = '#072916';
  g.lineWidth = 6;
  g.beginPath();
  for (let p of sim.route) g.lineTo(...xy(p.x, p.z));
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#c1ff81';
  g.stroke();
  g.beginPath();
  g.arc(...xy(sim.p.x, sim.p.z), 7, 0, 2 * PI);
  g.fillStyle = '#143828';
  g.fill();
  g.stroke();
}
function positionCamera() {
  const pos = bot.root.position,
    aspect = innerWidth / innerHeight;
  cam.aspect = aspect;
  cam.fov = view === 'farm' ? 50 : 47;
  if (view === 'farm') {
    const dist = zoom * max(20.6, 9 / aspect);
    cam.position.set(farmX, dist * 0.92, farmZ + dist * 0.39);
    cam.lookAt(farmX, 0, farmZ);
  } else {
    const ang = sim.p.yaw + angle,
      inside = clamp(min(-sim.p.z, sim.p.z + 12) * 1.5, 0, 1);
    const dist = zoom * max(view === 'sensors' ? 1.3 : 0.93, 0.66 / aspect),
      a = ang + 0.3 * inside,
      cx = sin(a) * cos(elev),
      cz = cos(a) * cos(elev);
    const t = pos.clone().add(vec(0, 0.201, 0));
    cam.position.set(t.x + cx * dist, t.y + sin(elev) * dist, t.z + cz * dist);
    cam.lookAt(t);
  }
  let shift = panel && view !== 'sensors' && innerWidth > 620 ? $('inspector').offsetWidth * 0.49 : 0;
  if (view === 'sensors' && innerWidth > 620)
    shift = ($('inspector').offsetWidth - $('feeds').offsetWidth) / 2;
  cam.setViewOffset(innerWidth, innerHeight, shift, 0, innerWidth, innerHeight);
  cam.updateMatrixWorld();
  mapPath();
  if (view === 'farm')
    for (const b of $('laneLayer').children) {
      const q = b.point.clone().project(cam);
      b.style.left = (q.x + 1) * 50 + '%';
      b.style.top = (1 - q.y) * innerHeight * 0.5 - 68 + 'px';
      b.hidden = q.z > 1 || q.y > 1;
    }
}
let last = 0,
  lastUI = 0,
  frames = 0,
  measure = 0,
  lastPhone = 0;
function loop(now) {
  const dt = min(110, now - last || 16);
  last = now;
  if (!busy) {
    if (!sim.paused && !document.hidden) {
      clock += dt * +$('speed').value;
      let work = 0;
      while (clock >= 15 && !sim.paused && work < 24) {
        sim.step();
        clock -= 15;
        work++;
        if (sim.t % 120 === 0 && performance.now() - now > 17) break;
      }
      clock = min(clock, 360);
      sim.sync();
    } else clock = 0;
    const scale = sim.cfg.quality === 'low' ? 0.72 : 1;
    if (el.width !== Math.floor(innerWidth * scale) || el.height !== Math.floor(innerHeight * scale))
      sim.renderer.setSize(innerWidth * scale, innerHeight * scale, false);

    positionCamera();
    if (now - lastUI > 120) {
      refresh();
      lastUI = now;
    }
    if (now - lastPhone > 320 && view === 'follow' && !panel) {
      draw($('phone'), sim.phone());
      sim.book.preview();
      lastPhone = now;
    }
    sim.field.observer?.(view !== 'farm');
    sim.renderer.render(sim.scene, cam);
    sim.field.observer?.(false);
    frames++;
    if (now - measure >= 1000) {
      sim.fps = Math.round((frames * 1000) / (now - measure));
      frames = 0;
      measure = now;
    }
  }
  requestAnimationFrame(loop);
}
async function init() {
  icons();
  bot = await createRover();
  sim = world(el, bot);
  cam = new T.PerspectiveCamera(47, 1, 0.008, 110);
  const sources = await fetch('sources.json').then((r) => r.json());
  sim.modelOK = await fetch('models/greenguard_best_classifier.onnx')
    .then((r) => r.arrayBuffer())
    .then((b) => crypto.subtle.digest('SHA-256', b))
    .then(
      (b) =>
        Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('') ===
        'b7e8fefd17b098e706041d81dd255856c19170786efb0b73cb2a854f56e46f33',
    )
    .catch(() => false);
  sim.book = survey(sim, photos);
  sim.onPhoto = (site) => capture(true, site);
  sim.onFault = () => notice('Firmware stopped · Inspect the fault');
  ui = inspector({
    $,
    sim,
    photos,
    sources,
    icons,
    mode,
    notice,
    reset,
    openPanel,
    active,
    close: () => mode(view === 'farm' ? 'farm' : 'follow'),
  });
  controls();
  await reset(3, cfg);
  window.greenGuard = { sim, photos, mode, cam };
  requestAnimationFrame(loop);
}
init().catch((e) => {
  console.error(e);
  loading.textContent = 'Could not load GreenGuard · ' + e.message;
});
