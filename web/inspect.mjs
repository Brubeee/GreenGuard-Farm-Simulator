import { photoReview } from './survey.mjs';
import { states, reason } from './engine.mjs';
import { draw } from './world.mjs';
const names = {
  front: 'Waveshare camera',
  phone: 'Side phone',
  sonar: 'Ultrasonic sensors',
  esp: 'ESP32 controller',
  wheels: 'Wheel drive',
  gps: 'GPS receiver',
};
const desc = {
  front:
    'Original RGB565 inspection · 320 × 240 · 120 ms cadence. Toggle RGB / MASK to see the green samples and analysis zones.',
  phone:
    'Center square → bilinear 224 × 224 RGB → ONNX. Whole-image classification on rendered maize is experimental.',
  sonar:
    'Simulated echoes from stems in the side cones. A missing echo on either side and green below 70 / 1000 identify a blank gap.',
  esp: 'Actual firmware state and decisions. A latched fault requires resetting the virtual board.',
  wheels:
    'Signed 8-bit PWM from the firmware. Wheel speed and slip are estimates from the simulated drivetrain.',
  gps: 'Virtual GPS via NMEA. Positions use a fictional field origin. The route is measured independently in the 3D world.',
};
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const fmt = (x, n = 2) => x.toFixed(n),
  pc = (x) => fmt(x * 100, 1) + '%',
  cm = (x) => (x < 0 ? 'No echo' : fmt(x, 1) + ' cm');
const metric = (items) =>
  items.map(([key, value]) => '<div>' + esc(key) + '<b>' + esc(value) + '</b></div>').join('');
const options = (obj, sel) =>
  Object.entries(obj)
    .map(([k, v]) => '<option value="' + k + '" ' + (k === sel ? 'selected' : '') + '>' + v + '</option>')
    .join('');
const fields = [
  'Healthy rows',
  'Missing plants',
  'Dense foliage',
  'Uneven terrain',
  'Sensor interruption',
  'Disease survey',
];

function highlight(s) {
  return esc(s).replace(
    /(\/\/.*$)|("[^"]*")|\b(if|else|switch|return|const|float|static|void|double|struct|for|while|bool|int|auto|uint\d+_t|int\d+_t|let|function|async|await|export|true|false)\b|\b(\d+(?:\.\d+)?f?)\b/g,
    (m, comment, str, kw) =>
      comment ? '<u>' + m + '</u>' : kw ? '<strong>' + m + '</strong>' : '<i>' + m + '</i>',
  );
}
function metrics(k, v, p, photos) {
  const latest = photos.at(-1);
  switch (k) {
    case 'front':
      return [
        ['Green fraction', v.green + ' / 1000'],
        ['Confidence', v.confidence + ' / 1000'],
        ['Left · Center · Right', [v.z0, v.z1, v.z2].map((x) => Math.round(x * 100) + '%').join(' ')],
        ['Steering', v.steering],
        ['Last sequence', v.seq],
        ['Guidance age', v.age + ' ms'],
      ];
    case 'phone':
      return [
        ['Phone captures', photos.length],
        ['Last result', latest?.label || 'No photos yet'],
        ['ONNX score', latest?.modelScore != null ? pc(latest.modelScore) : '—'],
        ['App confidence', latest?.confidence != null ? pc(latest.confidence) : '—'],
        ['Crop', 'Maize'],
      ];
    case 'sonar':
      return [
        ['Left', cm(v.lcm)],
        ['Right', cm(v.rcm)],
        ['Sample ages', v.lage + ' / ' + v.rage + ' ms'],
        ['Blank candidate', (v.lcm < 0 || v.rcm < 0) && v.green < 70 ? 'Yes' : 'No'],
        ['Gap estimate', fmt(v.gap) + ' m'],
        ['Guidance age', v.age + ' ms'],
      ];
    case 'wheels':
      return [
        ['Requested L / R', v.reqL + ' / ' + v.reqR + ' ‰'],
        ['Signed PWM', v.left + ' / ' + v.right],
        ['Simulated RPM', [p.vl, p.vr].map((x) => fmt((x * 30) / (Math.PI * 0.035), 1)).join(' / ')],
        ['Slip estimate', pc(p.slip)],
        ['Ground speed', fmt(p.speed, 3) + ' m/s'],
        ['Wheel track', '267 mm'],
      ];
    case 'gps':
      return [
        ['Latitude', fmt(v.lat, 6)],
        ['Longitude', fmt(v.lon, 6)],
        ['Path length', fmt(p.dist) + ' m'],
        ['Along row', fmt(-p.z) + ' m'],
      ];
    default:
      return [
        ['Board state', states[v.state]],
        ['Steering', v.steering],
        ['Confidence', v.confidence + ' / 1000'],
        ['Signed PWM', v.left + ' / ' + v.right],
        ['BLE link', v.link ? 'Connected' : 'Disconnected'],
        ['Last command', { 400: 'Start accepted', 423: 'Start requested', 416: 'Stop' }[v.command] || 'None'],
      ];
  }
}
function trace(c, sim, k, v) {
  const g = c.getContext('2d');
  g.fillStyle = '#0c1411';
  g.fillRect(0, 0, 480, 142);
  g.lineWidth = 1;
  g.strokeStyle = '#394a3a';
  g.fillStyle = '#aab9a9';
  g.font = '12px Plex';
  if (k === 'gps') {
    for (let i = 0; i < 9; i++) {
      g.fillRect(62, 10 + i * 15, 359, 2);
    }
    g.strokeStyle = '#bde88b';
    g.lineWidth = 3;
    g.beginPath();
    for (let p of sim.route) g.lineTo(62 - 30 * p.z, 71 + 20 * p.x);
    g.stroke();
    g.beginPath();
    g.arc(62 - 30 * sim.p.z, 71 + 20 * sim.p.x, 5, 0, Math.PI * 2);
    g.fillStyle = '#ffca72';
    g.fill();
    g.fillText('0 m', 15, 71);
    g.fillText('12 m', 427, 71);
  } else {
    for (const dir of [-1, 1]) {
      const dist = dir === 1 ? v.rcm : v.lcm,
        d = dist < 0 ? 195 : Math.min(195, dist * 4);
      g.beginPath();
      g.moveTo(240 + dir * 33, 62);
      g.lineTo(240 + dir * (33 + d), 62 - 0.23 * d);
      g.lineTo(240 + dir * (33 + d), 62 + 0.23 * d);
      g.fillStyle = dist < 0 ? '#925835' : '#466e40';
      g.fill();
      g.fillStyle = '#d1eda7';
      g.fillText(cm(dist), dir === 1 ? 334 : 60, 125);
    }
    g.fillStyle = '#e7ebd8';
    g.fillRect(207, 21, 66, 100);
    g.fillStyle = '#203728';
    g.fillText('FRONT', 221, 41);
  }
}
export function inspector({ $, sim, photos, sources, icons, mode, notice, reset, openPanel, active, close }) {
  const box = $('inspector');
  let type,
    k,
    review = null,
    selectedPhoto,
    lastLine,
    sourceName;
  const listen = (id, f) => ($(id).onclick = f);
  function head(title) {
    return (
      '<div class="row"><h3>' +
      title +
      '</h3><button id="close" title="Close"><i data-lucide="x"></i></button></div>'
    );
  }
  function header(title, content) {
    box.innerHTML = head(title) + content;
    box.scrollTop = 0;
    listen('close', close);
    icons();
  }
  function open(name, part) {
    type = name;
    review = null;
    k = part || 'front';
    lastLine = -1;
    if (type === 'sensors') {
      header(
        'Sensor bench',
        '<select id="part">' +
          options(names, k) +
          '</select><p>' +
          desc[k] +
          '</p><div class="metrics" id="stats"></div><div id="extra"></div><p class="mono" id="decision"></p><div class="row"><button class="primary" id="goCode">View source →</button><span id="fps"></span></div><div class="eyebrow">SIMULATED INTERRUPTIONS</div><div class="grid"><button id="drop"></button><button id="stall"></button><button id="link"></button><button id="library">Review photos</button></div>',
      );
      $('part').onchange = (e) => open(type, e.target.value);
      listen('goCode', () => mode('code', k));
      if (['gps', 'sonar'].includes(k))
        $('extra').innerHTML = '<canvas id="trace" width=480 height=142></canvas>';
      listen('drop', () => (sim.drop = !sim.drop));
      listen('stall', () => (sim.stall = !sim.stall));
      listen('link', () => sim.action(sim.v.link ? 3 : 4));
      listen('library', () => $('gallery').click());
    } else if (type === 'code') {
      k = part || 'esp';
      sourceName =
        k === 'front' ? 'GreenGuardPath.ino' : k === 'phone' ? 'plant-model.mjs' : 'GreenGuardRover.ino';
      header(
        'Live source',
        '<div class="row"><select id="file">' +
          options(Object.fromEntries(Object.keys(sources).map((s) => [s, s])), sourceName) +
          '</select><small id="location"></small></div><div class="sub" id="decision"></div><div id="source"></div><div id="strip"><canvas id="record" width=320 height=240 style="width:29%"></canvas><div style="flex:1;min-width:0"><div class="row"><b id="stamp"></b><button id="live">Live</button></div><input type="range" id="history" min=0 max=1 value=1 aria-label="Last thirty seconds"></div></div><div class="metrics" id="stats"></div><div class="sub" id="context"></div>',
      );
      $('file').onchange = (e) => {
        sourceName = e.target.value;
        k =
          sourceName === 'plant-model.mjs' ? 'phone' : sourceName === 'GreenGuardRover.ino' ? 'esp' : 'front';
        source();
        update();
      };
      $('history').oninput = (e) => {
        sim.paused = true;
        review = sim.history[+e.target.value];
        update();
      };
      listen('live', () => {
        review = null;
        update();
      });
      source();
    } else if (type === 'log') {
      header(
        'Maize field log',
        '<p>This session · Simulated GPS and crop rows · Experimental ONNX predictions</p><div class="row"><button id="exportCsv" class="primary">Export CSV</button><button id="viewPhotos" class="selected">Review photos →</button></div><div id="fieldTable"></div><p>Export before reloading. Samples include each state transition and approximately one reading per simulated second in motion. Sonar −1 means no echo.</p>',
      );
      listen('exportCsv', sim.book.exportCsv);
      listen('viewPhotos', () => $('gallery').click());
      sim.book.report();
      return;
    } else if (type === 'settings') {
      settings();
      return;
    } else if (type === 'photos') {
      selectedPhoto = part || photos.at(-1);
      album();
      return;
    } else if (type === 'help') {
      header(
        'Scouting a row',
        '<p><a style="color:var(--lime)" href="./recorded/index.html" target="_blank" rel="noopener">Open recorded Row 04 survey ↗</a></p><p>Disease survey adds close-ups at six stations per row. A 26° phone view frames a leaf as it passes. The phone reads the rendered photograph. The map shows the top maize class and raw model score for each plot. Open a marker to compare against the planted condition. Pale dots are regular photos.</p><p>Local AI requires the verified greenguard_best_classifier.onnx file in web/models. Reload after installing it.</p><p>Choose a lane in Farm. When both sonars and the camera are ready, press Start row. The firmware handles steering and reversal. Click the chassis, wheels or a sensor to inspect it.</p><p>Drag to orbit or pan the map. Scroll to zoom. Select the Waveshare image to open both cameras. Toggle RGB for the sampled green mask.</p><p>Space pauses time. Period advances one sensor frame. C captures the side camera. Stop sends the actual stop command. Reset restarts both virtual boards and returns to the entrance.</p><p>Photos and pins stay in this tab until you reload. These are synthetic inputs and experimental model results. A firmware completion signal does not verify physical return.</p><p>Offline · GreenGuard 9a06268 · simulation only</p>',
      );
      return;
    }
    update();
  }
  function source() {
    lastLine = -1;
    $('source').innerHTML =
      '<code>' +
      sources[sourceName]
        .split('\n')
        .map((s, i) => '<div><em>' + (i + 1) + '</em>' + highlight(s) + '</div>')
        .join('') +
      '</code>';
  }
  function update() {
    if (!$('stats')) return;
    const v = review || sim.v,
      p = review || sim.p;
    $('stats').innerHTML = metric(metrics(k, v, p, photos));
    $('decision').textContent =
      (v.state === 5 ? 'Board reports row complete' : reason(v)) +
      (v.state === 5 ? ' · ' + fmt(Math.abs(p.z - 0.12)) + ' m from entrance' : '');
    if (type === 'sensors') {
      $('drop').textContent = sim.drop ? 'Restore camera' : 'Drop camera';
      $('stall').textContent = sim.stall ? 'Restore sonar' : 'Stall sonars';
      $('link').textContent = sim.v.link ? 'Disconnect BLE' : 'Reconnect BLE';
      $('fps').textContent = (sim.fps || '—') + ' FPS';
      if ($('trace')) trace($('trace'), sim, k, v);
      if (k === 'phone' && photos.length) {
        const ph = photos.at(-1);
        if ($('extra').dataset.n !== String(photos.length)) {
          $('extra').dataset.n = photos.length;
          $('extra').innerHTML = '<img id="photo" src="' + ph.url + '">';
        }
      }
    } else if (type === 'code') {
      let line = v.line,
        live = true;
      if (sourceName === 'GreenGuardPath.ino') {
        line = v.camLine;
        live = v.age < 120;
      } else if (sourceName === 'plant-model.mjs') {
        line = 76;
        live = false;
      } else if (sourceName === 'guidance_wire.h') {
        line = sources[sourceName].split('\n').findIndex((x) => x.includes('bool parse(')) + 1;
        live = false;
      } else if (['wheels', 'gps', 'sonar'].includes(k)) {
        line = { wheels: 146, gps: 200, sonar: 284 }[k];
        live = false;
      }
      $('location').textContent = (live ? 'TRACE' : 'SOURCE') + ' L' + line;
      if (lastLine !== line) {
        const s = $('source');
        s.querySelector('.active')?.classList.remove('active');
        const row = s.querySelector('code').children[line - 1];
        if (row) {
          row.classList.add('active');
          s.scrollTop = row.offsetTop - s.offsetTop - s.clientHeight * 0.42;
          s.scrollLeft = 0;
        }
        lastLine = line;
      }
      $('history').max = sim.history.length - 1;
      $('history').value = review ? sim.history.indexOf(review) : sim.history.length - 1;
      $('stamp').textContent = (review ? 'History · ' : 'Live · ') + fmt(v.t / 1000, 3) + ' s';
      draw($('record'), review?.raw || sim.raw);
      $('context').textContent =
        sourceName === 'plant-model.mjs'
          ? 'Photo inference runs asynchronously. Results refer to the latest capture.'
          : (live ? 'Instrumented branch · ' : 'Function reference · ') + v.packet + ' · Simulated sensors';
    }
  }
  function album() {
    const ph = selectedPhoto;
    header(
      'Scouting photos · ' + photos.length,
      ph
        ? '<img id="photo" src="' +
            ph.url +
            '"><p>Row ' +
            (ph.row + 1) +
            ' · ' +
            fmt(Math.max(0, -ph.z)) +
            ' m · ' +
            (ph.site
              ? 'Plot ' + ph.site.id + ' · ' + ph.fov + '° close-up'
              : ph.auto
                ? 'Automatic'
                : 'Manual') +
            '</p><h3>' +
            esc(ph.label) +
            (ph.modelScore != null ? ' · ' + pc(ph.modelScore) + ' model score' : '') +
            '</h3>' +
            (ph.site
              ? '<div class="plotDetail"><small>PLANTED CONDITION · SIMULATION</small><strong>' +
                esc(ph.site.condition) +
                '</strong>Row ' +
                String(ph.row + 1).padStart(2, '0') +
                ' · ' +
                fmt(-ph.site.z) +
                ' m · Right side<br>Sim GPS ' +
                fmt(ph.site.lat, 7) +
                '° N, ' +
                fmt(ph.site.lon, 7) +
                '° E</div>'
              : '') +
            '<p>' +
            (ph.confidence != null
              ? 'Phone app confidence ' +
                pc(ph.confidence) +
                '. The ONNX model already outputs probabilities. The original app applies softmax again. '
              : '') +
            esc(ph.error || 'Local ONNX model on a synthetic frame. For simulation only.') +
            '</p><div class="row"><button id="locate" class="selected">Show on map</button><a download="GreenGuard-row-' +
            (ph.row + 1) +
            '-' +
            ph.t +
            '.jpg" href="' +
            ph.url +
            '" style="color:var(--lime)">Save image</a></div><div class="grid">' +
            photos
              .map(
                (a, i) =>
                  '<button data-p="' +
                  i +
                  '"><img src="' +
                  a.url +
                  '">Row ' +
                  (a.row + 1) +
                  ' · ' +
                  esc(a.label) +
                  '</button>',
              )
              .reverse()
              .join('') +
            '</div>'
        : '<p>Capture a side-facing image or start a pass. A photograph is saved here every two metres of travel.</p>',
    );
    if (ph) {
      photoReview(ph);
      listen('locate', () => mode('farm'));
      box.querySelectorAll('[data-p]').forEach(
        (b) =>
          (b.onclick = () => {
            selectedPhoto = photos[b.dataset.p];
            album();
          }),
      );
    }
  }
  function settings() {
    const c = sim.cfg,
      keys = {
        sun: ['Sun elevation', 10, 80, 1],
        density: ['Maize density ×', 0.45, 1.6, 0.05],
        height: ['Plant height (m)', 0.6, 2, 0.05],
        missing: ['Missing fraction', 0, 0.85, 0.05],
        roughness: ['Terrain roughness', 0, 1, 0.05],
        pitch: ['Camera tilt (°)', -8, 12, 1],
        fov: ['Vertical field of view (°)', 55, 100, 1],
      };
    header(
      'Field settings',
      '<label for="scenario">Scenario</label><select id="scenario">' +
        options(Object.fromEntries(fields.map((s) => [s, s])), c.scenario) +
        '</select><label for="quality">Graphics</label><select id="quality">' +
        options({ high: 'High · dynamic shadows', low: 'Performance · reduced detail' }, c.quality) +
        '</select>' +
        Object.entries(keys)
          .map(
            ([key, [text, min, max, step]]) =>
              '<label for="' +
              key +
              '">' +
              text +
              '<output id="' +
              key +
              'Val">' +
              c[key] +
              '</output></label><input type="range" id="' +
              key +
              '" min="' +
              min +
              '" max="' +
              max +
              '" step="' +
              step +
              '" value="' +
              c[key] +
              '">',
          )
          .join('') +
        '<p id="explain"></p><button class="primary" id="apply">Apply & reset row</button>',
    );
    const explain = () =>
      ($('explain').textContent =
        $('scenario').value === fields[4]
          ? 'Camera frames stop after one metre. Reset to try again.'
          : $('scenario').value === fields[5]
            ? 'Six sampled plants per lane at normal density. Includes healthy controls, common rust, northern leaf blight and gray leaf spot.'
            : 'These settings affect the simulated scene and optics. Firmware thresholds stay unchanged.');
    for (const key in keys) $(key).oninput = () => ($(key + 'Val').value = $(key).value);
    $('scenario').onchange = () => {
      const next = {
        density: 1,
        height: 1.35,
        missing: 0,
        roughness: 0.25,
        ...[{}, { missing: 0.42 }, { density: 1.5, height: 1.75 }, { roughness: 1 }, {}, {}][
          $('scenario').selectedIndex
        ],
      };
      for (const key in next) {
        $(key).value = next[key];
        $(key).oninput();
      }
      explain();
    };
    explain();
    listen('apply', () => {
      const next = { scenario: $('scenario').value, quality: $('quality').value };
      for (const key in keys) next[key] = +$(key).value;
      reset(sim.row, next);
    });
  }
  return {
    open,
    update,
    live: () => (review = null),
    fault() {
      review = sim.fault || sim.complete;
      sim.paused = true;
      update();
    },
    photosChanged() {
      if (type === 'photos' && !box.hidden) {
        if (document.activeElement?.id === 'observation') return;
        selectedPhoto ??= photos.at(-1);
        const top = box.scrollTop;
        album();
        box.scrollTop = top;
      }
    },
  };
}
