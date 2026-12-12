import * as T from 'three';

const { PI, sin, cos, abs, max, min, pow } = Math;
const TAU = 2 * PI;
function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
const V = (...a) => new T.Vector3(...a),
  C = (s) => new T.Color(s);
function model() {
  const pos = [],
    color = [],
    uv = [],
    tri = [];
  function vert(x, y, z, c, u = 0.25, v = 0) {
    pos.push(x, y, z);
    color.push(c.r, c.g, c.b);
    uv.push(u, v);
    return pos.length / 3 - 1;
  }
  function taper(a, b, r, s, c, d = c, n = 5) {
    const axis = b.clone().sub(a).normalize(),
      right = axis
        .clone()
        .cross(abs(axis.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0))
        .normalize(),
      up = axis.clone().cross(right);
    const k = pos.length / 3;
    for (let j = 0; j < n; j++) {
      const q = right
        .clone()
        .multiplyScalar(cos((j * TAU) / n))
        .addScaledVector(up, sin((j * TAU) / n));
      vert(...a.clone().addScaledVector(q, r).toArray(), c, 0.2, 0.1);
      vert(...b.clone().addScaledVector(q, s).toArray(), d, 0.21, 0.9);
      const i = k + j * 2,
        l = k + ((j + 1) % n) * 2;
      tri.push(i, l, i + 1, l, l + 1, i + 1);
    }
  }
  function mesh() {
    const g = new T.BufferGeometry();
    for (const [key, arr, item] of [
      ['position', pos, 3],
      ['color', color, 3],
      ['uv', uv, 2],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(arr, item));
    g.setIndex(tri);
    g.computeVertexNormals();
    return g;
  }
  return { vert, taper, tri, mesh };
}
function maize(variant, lod = false) {
  const rng = random(4748 + variant * 93),
    { vert, taper, tri, mesh } = model();
  // Height normalized to 1.35 m. Each leaf unfolds from a node on alternating sides.
  const green = C(0x879c56),
    pale = C(0xd6d857),
    dark = C(0x467447);
  taper(V(0, -0.024, 0), V(0, 1.19, 0), 0.014, 0.0045, C(0x77644a), pale, lod ? 5 : 10);
  if (!lod) {
    // Crown roots at the base of each stalk.
    for (let k = 0; k < 9; k++) {
      const a = k * 2.399 + variant,
        r = 0.026 + 0.01 * sin(k);
      taper(
        V(0.01 * sin(a), 0.048 + 0.007 * cos(k), 0.01 * cos(a)),
        V(r * sin(a), -0.013, r * cos(a)),
        0.0036,
        0.0012,
        C(0x947051),
        C(0x67472c),
        4,
      );
    }
  }
  const phase = (rng() - 0.5) * 0.8;
  for (let i = 0; i < 12; i++) {
    if (lod && [2, 5, 8, 10].includes(i)) continue;
    const y = 0.045 + 0.098 * i,
      angle = i * PI + phase + (rng() - 0.5) * 1.05,
      x = sin(angle),
      z = cos(angle),
      side = (rng() - 0.5) * 0.18,
      L = 0.21 + 0.365 * sin((PI * (i + 0.7)) / 13),
      reach = L * (1 - 0.5 * pow(i / 12, 3)),
      rise = 0.058 + 0.29 * (i / 11) + 0.036 * sin(variant * 17 + i * 5),
      fall = 0.12 + 0.17 * sin((i / 12) * PI) + 0.041 * cos(i * 3 + variant),
      width = 0.019 + 0.025 * sin((PI * (i + 0.5)) / 12),
      twist = rng() * 1.5 - 0.75;
    const shade = dark.clone().lerp(green, rng() * 0.38 + 0.04 * i);
    if (!lod) {
      taper(
        V(0, y - 0.015, 0),
        V(0, y + 0.008, 0),
        0.015 * (1 - i / 20),
        0.017 * (1 - i / 20),
        shade,
        green,
        6,
      );
    }
    const cuts = lod ? 4 : 19;
    for (let j = 0; j <= cuts; j++) {
      const t = j / cuts,
        arc = (1 - cos(t * PI * 0.67)) * 0.68,
        w = width * (1 + 0.045 * sin(t * 41 + angle)) * pow(max(0.0001, sin((0.13 + 0.87 * t) * PI)), 0.65),
        h = y + rise * sin(PI * 0.72 * t) + (0.06 + (0.18 * i) / 11) * t - fall * t * t,
        span = reach * (0.72 * t + 0.28 * arc),
        bend = side * t * t,
        ripple = sin(22 * t + angle) * 0.006 * t;
      const c = shade
        .clone()
        .lerp(pale, 0.12 * t)
        .multiplyScalar(0.57 + 0.51 * sin(PI * 0.58 * t));
      if (i < 3) c.lerp(C(0xc89b48), 0.2 * t * t);
      if (variant === 4 && i === 1) c.lerp(C(0xab713e), 0.78 * t);
      if (t > 0.92 && i < 3) c.lerp(C(0xca8c3f), 0.72);
      const steps = lod ? 1 : 4;
      for (let q = 0; q <= steps; q++) {
        const s = (2 * q) / steps - 1,
          d = bend + s * w * (1 + ripple * 11);
        const p = vert(
          span * x + d * z,
          h +
            abs(s) * (0.011 * (1 - t) + ripple + 0.004 * sin(15 * t + variant)) +
            s * w * (twist * t + 0.24 * sin(9 * t + i)),
          span * z - d * x,
          c,
          q / steps,
          t,
        );
        if (q && j) tri.push(p - steps - 2, p - 1, p, p - steps - 2, p, p - steps - 1);
      }
    }
  }
  if (!lod) {
    const a = phase + 1.1,
      dx = sin(a),
      dz = cos(a);
    const ear = (t) => V(0.054 * dx * t, 0.61 + 0.175 * t, 0.054 * dz * t);
    taper(ear(0), ear(0.4), 0.012, 0.027, dark, green, 8);
    taper(ear(0.4), ear(1), 0.027, 0.007, green, pale, 8);
    for (let j = 0; j < 6; j++) {
      const b = ear(1).add(V((rng() - 0.5) * 0.034, 0.023 * rng(), (rng() - 0.5) * 0.034));
      taper(ear(0.93), b, 0.003, 0.0007, C(0xd99246), C(0x925926), 3);
    }
  }
  for (let j = 0; j < (lod ? 1 : 9); j++) {
    const angle = j * 2.4,
      len = j ? 0.05 + 0.045 * rng() : 0;
    taper(
      V(0, 1.16, 0),
      V(sin(angle) * len, j ? 1.224 + 0.098 * rng() : 1.35, cos(angle) * len),
      0.0035,
      0.001,
      C(0xd5b851),
      C(0xffe4a3),
      3,
    );
  }
  return mesh();
}
export function createField(scene, config) {
  const {
    sun = 40,
    density = 1,
    height: crop = 1.35,
    missing = 0,
    roughness = 0.25,
    quality = 'high',
  } = config;
  const root = new T.Group(),
    plants = [],
    textures = [],
    clock = { value: 0 },
    high = quality !== 'low';
  const add = (obj) => (root.add(obj), obj);
  root.name = 'Maize acreage';
  scene.add(root);
  const rng = random(743),
    dummy = new T.Object3D();
  const loader = new T.TextureLoader();
  function map(name, srgb = true) {
    const tex = loader.load(new URL('./assets/field-' + name + '.jpg', import.meta.url).href);
    if (srgb) tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = high ? 4 : 1;
    textures.push(tex);
    return tex;
  }
  const theta = (sun * PI) / 180,
    light = add(new T.DirectionalLight(0xffedcc, 2.15 + 0.8 * sin(theta)));
  light.castShadow = high;
  const target = add(new T.Object3D());
  light.target = target;
  const offset = V(-0.63 * cos(theta), sin(theta), 0.777 * cos(theta)).multiplyScalar(11);
  const box = 3.4;
  Object.assign(light.shadow.camera, { left: -box, right: box, top: box, bottom: -box, near: 0.3, far: 23 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.set(1536, 1536);
  light.shadow.bias = -0.00014;
  light.shadow.normalBias = 0.003;
  add(new T.HemisphereLight(0xe1f4ff, 0xe3b477, 1.72));
  scene.background = C(0xc6e6f5);
  scene.fog = new T.FogExp2(0xdce3d8, 0.016);
  const smooth = (t) => {
    t = max(0, min(1, t));
    return t * t * (3 - 2 * t);
  };
  const infield = (z) => smooth((z + 12.38) * 3.3) * smooth((0.38 - z) * 3.3);
  function height(x, z) {
    const rows = cos((TAU * x) / 0.75),
      ridges = pow((rows + 1) / 2, 3);
    const track = Math.abs(Math.abs(x - 0.75 * Math.floor(x / 0.75) - 0.375) - 0.125);
    const rut = 0.004 * smooth(1 - track / 0.034);
    return (
      infield(z) * (0.035 * ridges - rut) +
      roughness *
        (0.015 * sin(6 * x + z) * sin(3 * z) + 0.007 * sin(17 * x - 13 * z) + 0.003 * cos(27 * z + 5 * x))
    );
  }
  const ground = new T.PlaneGeometry(24, 26, high ? 480 : 260, high ? 240 : 120)
    .rotateX(-PI / 2)
    .translate(0, 0, -6);
  const attr = ground.attributes.position,
    colors = [];
  for (let i = 0; i < attr.count; i++) {
    let x = attr.getX(i),
      z = attr.getZ(i);
    attr.setY(i, height(x, z));
    const track = abs(abs(x - 0.75 * Math.floor(x / 0.75) - 0.375) - 0.125);
    const occlusion =
      infield(z) * (0.36 * pow((1 + cos((TAU * x) / 0.75)) * 0.5, 2) + 0.19 * smooth(1 - track / 0.035));
    const v = 0.96 - occlusion + 0.07 * sin(x * 2 + cos(z * 3)) + 0.046 * cos(2.5 * z - x);
    colors.push(v, v, v);
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  const soil = map('loam'),
    normal = map('loam-normal', false),
    surface = map('loam-arm', false);
  for (const tex of [soil, normal, surface]) tex.repeat.set(16.8, 18.2);
  ground.setAttribute('uv1', ground.getAttribute('uv'));
  const earth = add(
    new T.Mesh(
      ground,
      new T.MeshStandardMaterial({
        map: soil,
        normalMap: normal,
        normalScale: new T.Vector2(0.73, 0.73),
        color: 0xe5d4bd,
        roughnessMap: surface,
        aoMap: surface,
        aoMapIntensity: 0.83,
        roughness: 1,
        vertexColors: true,
      }),
    ),
  );
  earth.receiveShadow = true;
  // Soft contact occlusion follows chassis footprint over the deformed ground.
  const footprint = { value: new T.Vector4() };
  earth.onBeforeCompile = (shader) => {
    shader.uniforms.footprint = footprint;
    shader.vertexShader =
      'varying vec2 localGround;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalGround=position.xz;',
      );
    shader.fragmentShader =
      'varying vec2 localGround;uniform vec4 footprint;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        [
          'outgoingLight=outgoingLight*vec3(1.34,1.26,1.16)+vec3(.011,.0065,.003);',
          'float track=abs(abs(fract(localGround.x/.75)*.75-.375)-.1335);',
          'float lug=abs(fract((localGround.y+track*.65)/.025)-.5);',
          'float tireMark=(1.-smoothstep(.008,.021,track))*(1.-smoothstep(.16,.33,lug));',
          'outgoingLight*=1.-.23*tireMark;',
          'vec2 a=localGround-footprint.xy;',
          'vec2 b=abs(vec2(dot(a,footprint.zw*vec2(1.,-1.)),dot(a,footprint.wz)));',
          'float base=(1.-smoothstep(.05,.18,b.x))*(1.-smoothstep(.07,.205,b.y));',
          'float tire=1.-smoothstep(.008,.05,length(b-vec2(.1335,.1)));',
          'outgoingLight*=1.-.49*base-.54*tire;',
          '#include <opaque_fragment>',
        ].join('\n'),
      );
  };
  const ext = new T.PlaneGeometry(48, 48).rotateX(-PI / 2).translate(0, -0.065, -6);
  const uv = ext.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i));
  add(new T.Mesh(ext, new T.MeshLambertMaterial({ color: 0xa8aa7d, map: soil })));
  function instances(geo, mat, list, shadows = true) {
    if (!list.length) {
      geo.dispose();
      return;
    }
    const m = add(new T.InstancedMesh(geo, mat, list.length));
    list.forEach(({ x, y, z, s, angle, shade }, i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, angle, 0);
      dummy.scale.set(...s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (shade) m.setColorAt(i, shade);
    });
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    return m;
  }
  const focus = { value: new T.Vector3() },
    observer = { value: 0 };
  const leaf = map('blade'),
    damaged = map('rust');
  const foliage = [leaf, damaged].map((tex) => {
    const mat = new T.MeshLambertMaterial({
      map: tex,
      side: T.DoubleSide,
      vertexColors: true,
      emissive: 0x091906,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = clock;
      shader.uniforms.uFocus = focus;
      shader.uniforms.uObserver = observer;
      shader.fragmentShader =
        'uniform vec3 uFocus;uniform float uObserver;\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          [
            '#include <clipping_planes_fragment>',
            'if(uObserver>0.5){vec3 toBot=(viewMatrix*vec4(uFocus,1.)).xyz;vec3 toLeaf=-vViewPosition;float u=dot(toLeaf,toBot)/dot(toBot,toBot);if(u<0.88&&length(toLeaf-toBot*u)<.225)discard;}',
          ].join('\n'),
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        [
          '#include <map_fragment>',
          'float rib=abs(vMapUv.x-.5);',
          'float fine=sin(155.*vMapUv.x+sin(13.*vMapUv.y));',
          'diffuseColor.rgb*=.96+.045*fine;',
          'if(rib>.28&&rib<.31){diffuseColor.rgb*=vec3(.77,.78,.68);}',
          'float midrib=1.-smoothstep(.009,.035,rib);',
          'float veins=pow(.5+.5*cos(143.*rib+vMapUv.y*3.),6.);',
          'float sheen=.5+.5*sin(vMapUv.y*46.+rib*41.);',
          'diffuseColor.rgb*=.87+.13*sheen+.12*veins;',
          'diffuseColor.rgb+=vec3(.135,.16,.047)*midrib;',
          'diffuseColor.rgb*=gl_FrontFacing?vec3(.98,1.,1.):vec3(1.06,1.11,.95);',
        ].join('\n'),
      );
      shader.vertexShader =
        'uniform float uWind;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          [
            '#include <begin_vertex>',
            'vec2 anchor=instanceMatrix[3].xz;',
            'float gust=sin(dot(anchor,vec2(1.1,.71))+uWind*1.85);',
            'transformed.x+=.017*gust*position.y*position.y+.006*sin(4.0*uWind+anchor.x)*position.z;',
            'transformed.z+=.006*gust*position.y;',
          ].join('\n'),
        );
    };
    return mat;
  });
  // Batch by variant. Near and far meshes share transforms, but detailed stems,
  // ribs, ears and tassels are drawn only in a neighborhood of the rover.
  // Regular sampling plots, independent of the phone classifier. Each pair of
  // leaf blades is attached to a real stem, including the healthy controls.
  const sites = [],
    survey = config.scenario === 'Disease survey';
  const conditions = ['Common rust', 'Northern leaf blight', 'Cercospora / gray leaf spot', 'Healthy'];
  const library = [
    ['05', '02'],
    ['12', '19'],
    ['23', '25'],
    ['32', '31'],
  ];
  const groupsByImage = new Map();
  const variants = Array.from({ length: 8 }, () => []);
  for (let row = -12; row <= 12; row++) {
    const total = Math.max(1, Math.round(60 * density));
    for (let j = 0; j <= total; j++) {
      const skip = rng() < missing;
      const x = row * 0.75 + (rng() - 0.5) * 0.026,
        z = (-12 * j) / total + (rng() - 0.5) * 0.022;
      const s = (crop / 1.35) * (0.91 + rng() * 0.17),
        w = (0.91 + rng() * 0.21) * pow(density, 0.34);
      const idx = Math.floor(rng() * 8);
      const p = {
        x,
        y: abs(x) < 12 ? height(x, z) : -0.064,
        z,
        s: [w, s, w],
        angle: (rng() - 0.5) * 0.36,
        shade: C(0xe2f3ed)
          .lerp(C(0xedd472), rng() * 0.6)
          .multiplyScalar(0.96 + 0.12 * sin(j * 3.5 + row)),
      };
      if (!skip) {
        variants[idx].push(p);
        const plant = { x, z, plantRow: row, slot: j, height: 1.35 * s };
        plants.push(plant);
        const k = Math.round((-z - 0.8) / 2);
        if (
          survey &&
          row >= -3 &&
          row <= 4 &&
          k >= 0 &&
          k < 6 &&
          j === Math.round(((0.8 + 2 * k) * total) / 12)
        ) {
          const kind = ([0, 1, 2, 3, 0, 2][k] + row + 4) % 4;
          const photo = library[kind][(row + 4 + Math.floor(k / 4)) % 2];
          const site = {
            id: row + 4 + '-' + (k + 1),
            row: row + 3,
            x,
            z,
            slot: j,
            lat: 22.35 - z / 111320,
            lon: 72.58 + x / 102960,
            condition: conditions[kind],
            photo,
          };
          plant.site = site;
          sites.push(site);
          if (!groupsByImage.has(photo)) groupsByImage.set(photo, []);
          groupsByImage
            .get(photo)
            .push({
              ...p,
              angle: p.angle * 0.25,
              s: [1 + 0.025 * sin(j), Math.min(1.1, 0.85 + 0.15 * s), 1 + 0.045 * cos(j)],
              shade: C(0xffffff),
            });
        }
      }
    }
  }
  for (const [key, list] of groupsByImage) {
    const tex = map('sample-' + key);
    tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
    const mat = new T.MeshLambertMaterial({
      map: tex,
      side: T.DoubleSide,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.35,
    });
    const mesh = instances(scoutBlades(key), mat, list, true);
    mesh.name = 'Maize leaf specimens ' + key;
  }
  const groups = [];
  variants.forEach((list, i) => {
    if (!list.length) return;
    const material = foliage[+(i === 6 && !survey && config.scenario !== 'Healthy rows')];
    const near = instances(maize(i, false), material, list, true),
      far = instances(maize(i, true), material, list, false);
    for (const m of [near, far]) m.frustumCulled = false;
    groups.push({ near, far, list });
  });
  let prevX, prevZ;
  function lod(x, z) {
    const px = Math.round(x * 2) / 2,
      pz = Math.round(z * 2) / 2;
    if (prevX === px && prevZ === pz) return;
    prevX = px;
    prevZ = pz;
    for (const { near, far, list } of groups) {
      near.count = far.count = 0;
      for (const p of list) {
        const m = (p.x - px) ** 2 + (p.z - pz) ** 2 < (high ? 11 : 3.6) ? near : far;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.angle, 0);
        dummy.scale.set(...p.s);
        dummy.updateMatrix();
        m.setMatrixAt(m.count, dummy.matrix);
        m.setColorAt(m.count++, p.shade);
      }
      for (const m of [near, far]) {
        m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      }
    }
  }
  orchard({ add, instances, height, plants, high, offset });
  farmland({ add, instances, high });
  function update(seconds, pos, yaw = 0) {
    footprint.value.set(pos.x, pos.z, cos(yaw), sin(yaw));
    focus.value.copy(pos);
    focus.value.y += 0.2;
    clock.value = seconds;
    lod(pos.x, pos.z);
    target.position.set(Math.round(pos.x * 10) * 0.1, 0, Math.round(pos.z * 10) * 0.1);
    light.position.copy(target.position).add(offset);
  }
  update(0, V(0, 0, 0));
  function dispose() {
    root.removeFromParent();
    root.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    light.shadow.dispose();
    textures.forEach((t) => t.dispose());
    foliage.forEach((m) => m.dispose());
  }
  return {
    height,
    plants,
    sites,
    update,
    dispose,
    observer(on) {
      observer.value = +on;
    },
  };
}

function orchard({ add, instances, height, plants, high, offset }) {
  const rng = random(4429),
    plain = new T.MeshLambertMaterial(),
    vegetation = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
  // Grass and small weeds grow around the root zone and do not occupy an empty headland.
  const turf = model(),
    tufts = [],
    litter = [],
    stones = [];
  for (let j = 0; j < (high ? 15 : 8); j++) {
    const a = j * 2.399,
      d = 0.025 + rng() * 0.065,
      l = 0.047 + rng() * 0.096,
      w = 0.002 + rng() * 0.005;
    const c = C(0x4a6e2a).lerp(C(0x96994b), rng());
    const base = V(sin(a) * 0.009, -0.008, cos(a) * 0.009),
      mid = V(sin(a) * d * 0.38, l * 0.77, cos(a) * d * 0.38);
    const tip = V(sin(a) * d, l, cos(a) * d),
      left = V(cos(a) * w, 0, -sin(a) * w);
    for (const p of [base, mid])
      for (const sign of [-1, 1])
        turf.vert(
          ...p.clone().addScaledVector(left, sign).toArray(),
          c.clone().multiplyScalar(p === base ? 0.35 : 1),
        );
    const i = turf.vert(...tip.toArray(), c);
    turf.tri.push(i - 4, i - 3, i - 2, i - 3, i - 1, i - 2, i - 2, i - 1, i);
  }
  for (const plant of plants) {
    if (abs(plant.x) > 3.4) continue;
    for (let j = 0; j < 2; j++) {
      const x = plant.x + (rng() - 0.5) * 0.15,
        z = plant.z + (rng() - 0.5) * 0.19,
        size = 0.18 + rng() ** 2 * 0.86;
      tufts.push({ x, z, y: height(x, z), angle: rng() * TAU, s: [size, size, size] });
    }
  }
  if (tufts.length) instances(turf.mesh(), vegetation, tufts, false).receiveShadow = true;
  const dry = model();
  for (let j = 0; j < 6; j++) {
    const t = j / 5,
      w = 0.007 * sin(t * PI + 0.05);
    const c = C(0xb8823b).lerp(C(0xffda8e), t * 0.84);
    dry.vert(-w, 0.005 + 0.01 * sin(t * PI), 0.091 * (t - 0.5), c);
    const k = dry.vert(w, 0.002 + 0.007 * sin(t * PI), 0.091 * (t - 0.5), c);
    if (j) dry.tri.push(k - 3, k - 2, k, k - 3, k, k - 1);
  }
  for (let j = 0; j < (high ? 3700 : 1300); j++) {
    const x = rng() * 7 - 3.5,
      z = rng() * 16 - 14,
      l = 0.003 + 0.016 * rng() ** 3;
    stones.push({
      x,
      y: height(x, z) - 0.001,
      z,
      angle: rng() * TAU,
      s: [l * 1.45, l * 0.65, l],
      shade: C(0x5f4127).lerp(C(0xb89772), rng() ** 2),
    });
    if (j % 4 === 0) {
      const w = 0.35 + rng();
      litter.push({
        x,
        y: height(x, z),
        z,
        angle: rng() * TAU,
        s: [w, w, w],
        shade: C(0x825530).lerp(C(0xbaa879), rng()),
      });
    }
  }
  instances(new T.IcosahedronGeometry(1, 0), plain, stones, false).receiveShadow = true;
  instances(dry.mesh(), vegetation, litter, false).receiveShadow = true;
}

function farmland({ add, instances, high }) {
  const rng = random(7711),
    beams = [],
    wires = [],
    poles = [];
  // Across the headland, bands of younger crops break up the field edge.
  const border = [];
  for (const end of [-1, 1])
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 107; j++) {
        const x = (j - 53) * 0.32 + 0.08 * rng(),
          z = -6 + end * (17.9 + 0.56 * i + 0.12 * rng());
        const s = 0.6 + 0.22 * rng();
        border.push({
          x,
          y: -0.03,
          z,
          angle: 1.32 + rng() * 0.5,
          s: [1, s, 1],
          shade: C(0xffffff).multiplyScalar(0.58 + rng() * 0.46),
        });
      }
  instances(
    maize(5, true),
    new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
    border,
    false,
  );
  const shades = new T.MeshLambertMaterial();
  // A distant utility line follows the western boundary.
  for (let j = 0; j < 7; j++) {
    const x = -11.4,
      z = -32 + 8 * j;
    poles.push({ x, y: 2.64, z, angle: 0, s: [0.061, 5.48, 0.061], shade: C(0x726252) });
    beams.push({ x, y: 5.12, z, angle: 0, s: [1.25, 0.065, 0.065], shade: C(0x604634) });
    for (const sign of [-1, 1]) {
      beams.push({ x: x + 0.54 * sign, y: 5.2, z, angle: 0, s: [0.07, 0.14, 0.07], shade: C(0x5e6f74) });
      if (j === 6 || !high) continue;
      const points = [];
      for (let n = 0; n < 13; n++)
        points.push(V(x + 0.54 * sign, 5.24 - 0.22 * sin((PI * n) / 12), z + (8 * n) / 12));
      for (let n = 0; n < 12; n++) wires.push(...points[n].toArray(), ...points[n + 1].toArray());
    }
  }
  if (wires.length) {
    const lines = new T.BufferGeometry();
    lines.setAttribute('position', new T.Float32BufferAttribute(wires, 3));
    add(new T.LineSegments(lines, new T.LineBasicMaterial({ color: 0x393429 })));
  }
  for (let i = 0; i < 24; i++) {
    const z = -18 + i * 1.1,
      x = 10.15;
    poles.push({ x, y: 0.47, z, angle: 0, s: [0.042, 1.18, 0.042], shade: C(0x846347) });
    if (i > 0)
      for (const y of [0.36, 0.79])
        beams.push({ x, y, z: z - 0.55, angle: 0, s: [0.05, 0.075, 1.1], shade: C(0x8d7659) });
  }
  instances(new T.CylinderGeometry(0.84, 1, 1, 7), shades, poles, false);
  instances(new T.BoxGeometry(1, 1, 1), shades, beams, false);
}

// A folded midrib, gently scalloped margins and two hanging tips. UV windows
// stay inside photographed tissue and away from specimen backgrounds.
function scoutBlades(key) {
  const pos = [],
    uv = [],
    tris = [];
  const [cx, span] = {
    '05': [0.51, 0.55],
    '02': [0.51, 0.39],
    12: [0.51, 0.64],
    19: [0.5, 0.78],
    23: [0.5, 0.58],
    25: [0.49, 0.5],
    32: [0.5, 0.98],
    31: [0.5, 0.98],
  }[key];
  for (let blade = 0; blade < 2; blade++) {
    const a = blade ? 2.04 : 0,
      start = pos.length / 3;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const arc = 0.185 * (1 - Math.pow(1 - t, 4)) - 0.012 * t;
      const h = 0.525 + 0.14 * sin(PI * t) - 0.43 * t * t + 0.22 * blade;
      const width = 0.058 * Math.pow(sin(PI * t), 0.56) * (0.52 + 0.65 * t);
      for (let b = 0; b <= 10; b++) {
        const q = b / 5 - 1;
        const d = arc + 0.004 * (1 - abs(q)) - 0.007 * q * q + 0.003 * q * sin(19 * t);
        const w = q * width * (1 + 0.035 * sin(33 * t + q)) + 0.009 * sin(9 * t) * t;
        pos.push(-d * cos(a) + w * sin(a), h + 0.003 * q * sin(t * 20), w * cos(a) + d * sin(a));
        uv.push(cx + q * span * 0.5, 0.5 + 5 * (h - 0.35 - 0.22 * blade));
        if (i && b) {
          const n = start + i * 11 + b;
          tris.push(n - 12, n - 11, n, n - 12, n, n - 1);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(tris);
  g.computeVertexNormals();
  return g;
}
