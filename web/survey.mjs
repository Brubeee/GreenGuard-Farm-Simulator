import { MODEL_CLASSES } from './model-provider.mjs';
import { states, rowX } from './engine.mjs';
import { findPlantCenters } from './plant-count.mjs';
const $ = (id) => document.getElementById(id),
  f = (x, n = 1) => Number(x).toFixed(n),
  pct = (x) => f(x * 100) + '%',
  cm = (x) => (x < 0 ? 'No echo' : f(x) + ' cm');
const small = document.createElement('canvas');
small.width = 320;
small.height = 180;
const g = small.getContext('2d', { willReadFrequently: true });
function regions(cover = false) {
  g.drawImage($('phone'), 0, 0, 320, 180);
  const image = g.getImageData(0, 0, 320, 180);
  if (cover) {
    let veg = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      const red = image.data[i],
        green = image.data[i + 1],
        blue = image.data[i + 2];
      if (
        green >= 35 &&
        green - red >= 9 &&
        green - blue >= 7 &&
        2 * green - red - blue >= 0.14 * (red + green + blue)
      )
        veg++;
    }
    $('canopy').textContent = pct(veg / (320 * 180));
  }
  return findPlantCenters(image);
}
export function survey(sim, photos) {
  const runs = [];
  let r,
    latest = 0,
    previous = '';
  function begin() {
    const row = sim.row;
    r = {
      id: runs.length + 1,
      row,
      side: sim.field.plants.filter((p) => p.plantRow === row - 3),
      slots: Math.round(60 * sim.cfg.density) + 1,
      scenario: sim.cfg.scenario,
      reach: 0,
      log: [],
      frames: 0,
      sum: 0,
      seen: new Set(),
    };
    runs.push(r);
    observe(sim.v, sim.p);
  }
  function observe(v, p) {
    r.dist = p.dist;
    r.state = v.state;
    if (Math.abs(p.x - rowX(r.row)) < 0.375) {
      r.reach = Math.max(r.reach, Math.min(12, -p.z));
      for (const a of r.side) if (Math.abs(a.z - p.z) < 0.025) r.seen.add(a.slot);
    }
    const active = v.state >= 1 && v.state <= 4;
    if (active && v.age === 0 && v.seq !== r.seq) {
      r.seq = v.seq;
      r.sum += v.confidence;
      r.frames++;
    }
    if (
      !r.log.length ||
      r.log.at(-1).board !== states[v.state] ||
      (v.t - r.log.at(-1).sim_ms >= 1000 && active)
    ) {
      r.log.push({
        sim_ms: v.t,
        board: states[v.state],
        x_m: f(p.x, 3),
        along_row_m: f(-p.z, 3),
        path_m: f(p.dist, 3),
        speed_mps: f(p.speed, 4),
        sim_lat: v.lat,
        sim_lon: v.lon,
        green_permille: v.green,
        path_conf_permille: v.confidence,
        steer: v.steering,
        left_cm: v.lcm,
        right_cm: v.rcm,
        pwm_l: v.left,
        pwm_r: v.right,
        sim_stems_passed: r.seen.size,
        firmware_line: v.line,
      });
    }
  }
  function update() {
    const v = sim.v,
      p = sim.p,
      list = photos.filter((o) => o.run === r.id);
    const values = {
      stand: r.seen.size + ' / ' + r.side.length,
      gaps: r.slots - r.side.length + ' missing',
      height: f(sim.cfg.height, 2) + ' m',
      center: f((p.x - rowX(sim.row)) * 100) + ' cm',
      speedLive: f(p.speed, 3) + ' m/s',
      rangeL: cm(v.lcm),
      rangeR: cm(v.rcm),
      motors: v.left + ' / ' + v.right,
      linkState: v.link ? 'BLE online' : 'BLE offline',
      coords: f(v.lat, 6) + '° N · ' + f(v.lon, 6) + '° E',
      greenLive: f(v.green / 10) + '%',
      zLeft: pct(v.z0),
      zCenter: pct(v.z1),
      zRight: pct(v.z2),
      nextShot:
        f(
          Math.max(
            0,
            Math.min(
              sim.next - p.dist,
              ...sim.sites
                .filter((s) => !sim.sampled.has(s.id) && s.z < p.z - 0.031)
                .map((s) => p.z - 0.031 - s.z),
            ),
          ),
          2,
        ) + ' m',
      photosLive: list.length,
      sideMarks: latest + ' regions',
      lastLabel: list.at(-1)?.label || (sim.modelOK ? 'Awaiting photo' : 'Model unavailable'),
      steer: v.steering > 0 ? 'R ' + v.steering : v.steering < 0 ? 'L ' + -v.steering : 'Straight',
    };
    for (const [id, x] of Object.entries(values)) {
      const e = $(id);
      if (e && e.textContent !== String(x)) e.textContent = x;
    }
    for (const id of ['zLeft', 'zCenter', 'zRight']) $(id).style.setProperty('--fill', values[id]);
    if ($('chart').offsetWidth) plot($('chart'), sim.history);
    if ($('fieldTable') && !$('inspector').hidden) report();
  }
  function plot(canvas, hist) {
    const ctx = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const newest = hist.at(-1)?.t || 0;
    ctx.strokeStyle = '#ffffff20';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo((w * i) / 5, 0);
      ctx.lineTo((w * i) / 5, h);
      ctx.stroke();
    }
    for (const [key, color] of [
      ['confidence', '#c0ee8e'],
      ['green', '#59cfdf'],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const v of hist)
        if (v.t >= newest - 10000)
          ctx.lineTo(w * (1 - (newest - v.t) / 10000), h - ((h - 6) * v[key]) / 1000 - 3);
      ctx.stroke();
    }
  }
  function report() {
    const results = photos.filter((p) => p.confidence != null);
    const rows = runs.filter((run) => run === r || run.dist > 0.001 || photos.some((p) => p.run === run.id));
    const html =
      '<div class="metrics">' +
      [
        [
          'Travel · all runs',
          f(
            rows.reduce((n, a) => n + a.dist, 0),
            2,
          ) + ' m',
        ],
        ['Photos', photos.length],
        ['Maize results', results.length],
        [
          'Pending / unavailable',
          photos.filter((p) => p.label === 'Analyzing…' || p.label === 'Model unavailable').length,
        ],
        ['Crop mismatches', photos.filter((p) => p.label === 'Crop mismatch').length],
        ['Reviewed counts', photos.filter((p) => p.reviewed).length],
      ]
        .map(([key, val]) => '<div>' + key + '<b>' + val + '</b></div>')
        .join('') +
      '</div><small>MAIZE · MODEL SUGGESTIONS BY PHOTO</small><div class="classes">' +
      MODEL_CLASSES.filter((o) => o.plant === 'maize')
        .map((o) => {
          let n = results.filter((p) => p.label === o.label).length;
          return (
            '<div class="dataLine"><span>' +
            o.label +
            '</span><meter min="0" max="' +
            Math.max(1, results.length) +
            '" value="' +
            n +
            '"></meter><b>' +
            n +
            '</b></div>'
          );
        })
        .join('') +
      '</div><p>Whole-frame predictions on rendered images can be wrong, even on bare soil. Crop mismatches are excluded.</p><small>ROW HISTORY · SIMULATION</small><table><thead><tr><th>Run / row</th><th>Reached</th><th>Stems¹</th><th>Mean conf.</th><th>Board</th></tr></thead><tbody>' +
      rows
        .slice()
        .reverse()
        .map(
          (o) =>
            '<tr><td>' +
            o.id +
            ' / ' +
            (o.row + 1) +
            '</td><td>' +
            f(o.reach, 2) +
            ' m</td><td>' +
            o.seen.size +
            '/' +
            o.side.length +
            '</td><td>' +
            (o.frames ? f(o.sum / o.frames / 10) + '%' : '—') +
            '</td><td>' +
            states[o.state] +
            '</td></tr>',
        )
        .join('') +
      '</tbody></table>' +
      '<p>¹ Unique right-side stems passed in the 3D scene. Reached is the furthest position along the row. Mean confidence uses fresh camera frames during motion.</p>' +
      '<small>ROW ' +
      (r.row + 1) +
      ' · RIGHT-HAND STAND</small><div class="plantStrip">' +
      Array.from(
        { length: r.slots },
        (_, j) =>
          '<i title="Slot ' +
          (j + 1) +
          '" class="' +
          (r.seen.has(j) ? 'seen' : r.side.some((p) => p.slot === j) ? 'present' : 'missing') +
          '"></i>',
      ).join('') +
      '</div><p>Green = passed · Grey = remaining · Amber = missing</p>';
    if (previous !== html || !$('fieldTable').firstChild) {
      $('fieldTable').innerHTML = html;
      previous = html;
    }
  }
  function exportCsv() {
    const all = [];
    for (const a of runs) {
      const info = {
        run: a.id,
        row: a.row + 1,
        scenario: a.scenario,
        sim_right_stems: a.side.length,
        sim_missing: a.slots - a.side.length,
      };
      for (const sample of a.log) all.push({ record: 'sample', ...info, ...sample });
      for (const p of photos.filter((p) => p.run === a.id))
        all.push({
          record: 'photo',
          ...info,
          sim_ms: p.t,
          board: states[p.state],
          sim_lat: p.lat,
          sim_lon: p.lon,
          x_m: p.x,
          along_row_m: -p.z,
          capture: p.auto ? 'auto' : 'manual',
          plot: p.site?.id,
          planted_condition: p.site?.condition,
          plant_along_m: p.site ? -p.site.z : '',
          plant_sim_lat: p.site?.lat,
          plant_sim_lon: p.site?.lon,
          phone_vfov: p.fov,
          onnx: p.label,
          onnx_score: p.modelScore,
          app_confidence: p.confidence,
          region_suggestions: p.suggestions,
          reviewed_count: p.reviewed ? p.points.length : '',
          note: p.note,
        });
    }
    const keys = [...new Set(all.flatMap((x) => Object.keys(x)))];
    const data = [
      keys.join(','),
      ...all.map((a) =>
        keys
          .map((k) => {
            let s = String(a[k] ?? '');
            if (k === 'note' && /^\s*[=+@-]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(','),
      ),
    ].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' }));
    a.download = 'GreenGuard-maize-survey.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return {
    observe,
    begin,
    update,
    exportCsv,
    report,
    runs,
    preview() {
      latest = regions(true).length;
    },
    annotate(ph) {
      Object.assign(ph, {
        run: r.id,
        points: regions(),
        lat: sim.v.lat,
        lon: sim.v.lon,
        state: sim.v.state,
        reviewed: false,
      });
      ph.suggestions = ph.points.length;
    },
  };
}
export function photoReview(ph) {
  const img = $('photo'),
    container = document.createElement('div');
  container.className = 'photoReview';
  img.before(container);
  container.append(img);
  const form = document.createElement('div');
  form.className = 'review';
  form.innerHTML =
    '<div class="row"><b id="markCount"></b><button id="confirmMarks" class="selected">Confirm count</button></div><div class="sub">Tap to add a plant. Tap a marker to remove it. Initial marks are green regions only.</div><input id="observation" maxlength="220" placeholder="Leaf spots, colour changes, other notes…" aria-label="Photo observation"><div class="sub">Simulated GPS · ' +
    f(ph.lat, 6) +
    '° N, ' +
    f(ph.lon, 6) +
    '° E</div>';
  if (ph.site) {
    const details = document.createElement('details');
    details.innerHTML = '<summary>Review plant count and add notes</summary>';
    const detail = document.querySelector('.plotDetail');
    detail.after(details);
    details.append(form);
    details.ontoggle = () => container.classList.toggle('counting', details.open);
    container.classList.add('closeup');
  } else container.after(form);
  $('observation').value = ph.note || '';
  $('observation').oninput = (e) => (ph.note = e.target.value);
  function paint() {
    container.querySelectorAll('button').forEach((el) => el.remove());
    $('markCount').textContent =
      ph.points.length +
      (ph.reviewed
        ? (ph.points.length === 1 ? ' plant' : ' plants') + ' · reviewed'
        : (ph.points.length === 1 ? ' mark' : ' marks') + ' · unverified');
    $('confirmMarks').textContent = ph.reviewed ? 'Edit count' : 'Confirm count';
    ph.points.forEach(({ x, y }, i) => {
      const b = document.createElement('button');
      b.style.left = 'clamp(11px,' + pct(x) + ',calc(100% - 11px))';
      b.style.top = 'clamp(11px,' + pct(y) + ',calc(100% - 11px))';
      b.title = 'Remove mark ' + (i + 1);
      b.textContent = i + 1;
      b.onclick = () => {
        ph.points.splice(i, 1);
        ph.reviewed = false;
        paint();
      };
      container.append(b);
    });
  }
  img.onclick = (e) => {
    if (ph.site && !container.classList.contains('counting')) return;
    const b = img.getBoundingClientRect();
    ph.points.push({ x: (e.clientX - b.x) / b.width, y: (e.clientY - b.y) / b.height });
    ph.reviewed = false;
    paint();
  };
  $('confirmMarks').onclick = () => {
    ph.reviewed = !ph.reviewed;
    paint();
  };
  paint();
}
