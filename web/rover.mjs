// The GLB is in metres. Detail helpers take millimetres in the same frame.
// X right, -Z forward, origin on the ground midway between the two axles.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const track = 0.267,
  radius = 0.035,
  wheelbase = 0.2,
  mm = 0.001;
const charcoal = 0x232929,
  black = 0x111919,
  silver = 0xb2b9b4,
  alloy = 0x778784;
function helper(parent, part) {
  // Collect small pieces as vertex-coloured triangles instead of one draw
  // call per screw or tread block. The source assembly nodes remain separate.
  const positions = [],
    normals = [],
    colors = [];
  function push(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const { position: p, normal: n } = geometry.attributes,
      c = new T.Color(color);
    const index = geometry.index;
    for (let i = 0; i < (index?.count ?? p.count); ++i) {
      const j = index ? index.getX(i) : i;
      positions.push(p.getX(j) * mm, p.getY(j) * mm, p.getZ(j) * mm);
      normals.push(n.getX(j), n.getY(j), n.getZ(j));
      colors.push(c.r, c.g, c.b);
    }
    geometry.dispose();
  }
  return {
    box: (w, h, d, ...rest) => push(new T.BoxGeometry(w, h, d), ...rest),
    cyl: (r, h, axis, c, x, y, z, sides = 20) =>
      push(
        new T.CylinderGeometry(r, r, h, sides),
        c,
        x,
        y,
        z,
        axis === 'z' ? Math.PI / 2 : 0,
        0,
        axis === 'x' ? Math.PI / 2 : 0,
      ),
    round: (d, h, w, r, c, x, y, z) => {
      const a = w / 2,
        b = h / 2,
        shape = new T.Shape();
      shape.moveTo(-a + r, -b);
      shape.lineTo(a - r, -b);
      shape.quadraticCurveTo(a, -b, a, -b + r);
      shape.lineTo(a, b - r);
      shape.quadraticCurveTo(a, b, a - r, b);
      shape.lineTo(-a + r, b);
      shape.quadraticCurveTo(-a, b, -a, b - r);
      shape.lineTo(-a, -b + r);
      shape.quadraticCurveTo(-a, -b, -a + r, -b);
      push(
        new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 5 }).translate(
          0,
          0,
          -d / 2,
        ),
        c,
        x,
        y,
        z,
        0,
        Math.PI / 2,
      );
    },
    finish(roughness = 0.48, metalness = 0.23) {
      const g = new T.BufferGeometry();
      for (const [key, array] of Object.entries({ position: positions, normal: normals, color: colors }))
        g.setAttribute(key, new T.Float32BufferAttribute(array, 3));
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness }));
      m.name = 'Detail_' + part;
      m.castShadow = m.receiveShadow = true;
      m.userData.part = part;
      parent.add(m);
      return m;
    },
  };
}
function wheelDetail(parent, side) {
  const { cyl, box, finish } = helper(parent, 'wheels');
  // Outside diameter including alternating lug tread is the CAD 70 mm.
  cyl(32.9, 19, 'x', 0x191c1c, 0, 0, 0, 48);
  for (let i = 0; i < 28; i++) {
    for (const half of [-1, 1]) {
      const a = ((i + half * 0.1) * Math.PI) / 14;
      box(9.8, 2.5, 4.7, 0x343634, half * 5, 33.54 * Math.cos(a), 33.54 * Math.sin(a), a);
    }
  }
  cyl(30.8, 19.7, 'x', 0x2b2e2d, 0, 0, 0, 40);
  cyl(24.9, 20, 'x', black, 0, 0, 0, 40);
  cyl(21.5, 20.3, 'x', 0xd0d3c6, 0, 0, 0, 36);
  cyl(19.9, 20.7, 'x', 0x283531, 0, 0, 0, 36);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    box(1.5, 14, 3.7, alloy, 10.4 * side, 12.8 * Math.cos(a), 12.8 * Math.sin(a), a);
    cyl(1.2, 1, 'x', silver, 11.5 * side, 9.1 * Math.cos(a), 9.1 * Math.sin(a), 6);
  }
  cyl(7.3, 23, 'x', 0x8d9d91, 0, 0, 0);
  cyl(4.5, 25, 'x', charcoal, 0, 0, 0, 6);
  cyl(2.7, 25.5, 'x', silver, 0, 0, 0);
  finish(0.61, 0.17);
}
function detail(root) {
  const deck = helper(root, 'esp');
  for (const x of [-74, 74])
    for (const z of [-105, -25, 25, 110]) {
      deck.cyl(3.2, 1.25, 'y', alloy, x, 145.6, z);
      deck.cyl(1.55, 0.25, 'y', charcoal, x, 146.3, z, 6);
    }
  deck.box(130, 0.45, 0.6, 0x52695e, 0, 151, 0);
  deck.box(66, 0.4, 2.2, 0x80b157, 0, 151.1, -111);
  for (const side of [-1, 1]) {
    deck.box(2, 11, 41, black, 80 * side, 119, 122);
    for (let j = -2; j <= 2; j++) deck.box(1, 7, 2, 0x55635b, 81 * side, 119, 122 + j * 6);
    deck.box(13, 6, 2, 0xf6903b, side * 58, 117, 145);
  }
  deck.finish();
  const gps = helper(root, 'gps');
  gps.box(39, 1.8, 39, 0x1b473a, 0, 152, 110);
  gps.box(29, 5.6, 29, 0xe2c895, 0, 156, 110);
  gps.box(25, 0.8, 25, 0xba975f, 0, 159, 110);
  gps.cyl(2.7, 0.6, 'y', silver, 0, 159.5, 110);
  for (const x of [-17, 17]) for (const z of [93, 127]) gps.cyl(1.7, 1.5, 'y', silver, x, 153.5, z, 6);
  gps.finish();
  const sonar = helper(root, 'sonar');
  for (const side of [-1, 1])
    for (const z of [-57, -83]) {
      sonar.cyl(8.15, 5, 'x', silver, 89 * side, 114, z, 28);
      sonar.cyl(7.15, 0.5, 'x', charcoal, 91.6 * side, 114, z, 28);
      sonar.cyl(6.35, 0.5, 'x', 0x596465, 91.9 * side, 114, z, 28);
      for (let i = -4; i <= 4; i++)
        sonar.box(0.4, 2 * Math.sqrt(36 - i * i * 1.6), 0.33, black, 92.2 * side, 114, z + i * 1.25);
    }
  sonar.finish(0.38, 0.45);
  const front = helper(root, 'front');
  front.box(17, 17, 1.2, charcoal, 0, 115, -148);
  for (const x of [-7, 7]) for (const y of [108, 122]) front.cyl(1, 0.6, 'z', silver, x, y, -148.7, 6);
  front.cyl(6.5, 2.6, 'z', 0x22292b, 0, 115, -150, 28);
  front.cyl(5.6, 0.55, 'z', alloy, 0, 115, -151.4);
  front.cyl(4.9, 0.45, 'z', 0x0c161d, 0, 115, -151.8);
  front.cyl(3.3, 0.38, 'z', 0x243d54, 0, 115, -152.1);
  front.cyl(0.9, 0.12, 'z', 0x99d0d4, 1, 116, -152.4);
  front.finish(0.31, 0.38);
  const cam = helper(root, 'phone');
  cam.round(12, 75, 158, 8, 0x202628, 11, 363, 35);
  cam.round(12.2, 73, 156, 7, 0x344141, 11, 363, 35);
  cam.round(1, 71, 154, 6, 0x0b1818, 5.25, 363, 35);
  cam.round(2, 31, 33, 6, 0x171e22, 17.8, 380, -24);
  for (const [y, z] of [
    [387, -31],
    [373, -31],
    [380, -17],
  ]) {
    cam.cyl(6.45, 2, 'x', alloy, 19, y, z);
    cam.cyl(5.8, 2.2, 'x', black, 19.3, y, z);
    cam.cyl(4.3, 1, 'x', 0x203344, 20, y, z);
    cam.cyl(1.45, 0.3, 'x', 0x8aa7aa, 20.45, y + 1, z - 0.6);
  }
  cam.cyl(2.3, 1, 'x', 0xf5e7bc, 19.1, 390, -17);
  for (const z of [28.5, 41.5]) {
    cam.cyl(3, 2.4, 'x', alloy, -1, 405.5, z, 8);
    cam.cyl(1.5, 2.5, 'x', black, -1.4, 405.5, z, 6);
  }
  cam.cyl(3.5, 19, 'z', alloy, 0, 274, 35, 6);
  cam.finish(0.32, 0.28);
}
export async function createRover() {
  const { scene: root } = await new GLTFLoader().loadAsync(
    new URL('./assets/rover.glb', import.meta.url).href,
  );
  root.name = 'GreenGuard';
  const rocker = new T.Group(),
    wheels = [];
  rocker.name = 'Front rocker pivot';
  rocker.position.set(0, 0.042, -0.1);
  root.add(rocker);
  for (const mesh of [...root.children]) {
    if (!mesh.isMesh) continue;
    const n = mesh.userData.cadName;
    mesh.castShadow = mesh.receiveShadow = true;
    if (n.includes('REF_Phone') || n.includes('REF_GPS_Patch')) mesh.visible = false;
    if (n.includes('_Wheel_')) {
      mesh.visible = false;
      const spin = new T.Group();
      spin.position.copy(mesh.position);
      root.add(spin);
      const left = n.includes('_Left');
      wheelDetail(spin, left ? -1 : 1);
      wheels.push({ spin, left });
      if (n.startsWith('REF_Front_')) rocker.attach(spin);
    }
    if (n.startsWith('REF_Front_') || mesh.userData.printID === 9) rocker.attach(mesh);
  }
  detail(root);
  // Local coordinates keep surface wear attached to each spinning wheel.
  root.traverse((m) => {
    if (!m.isMesh || !m.visible || (!m.userData.printID && m.name !== 'Detail_wheels')) return;
    const tire = m.name === 'Detail_wheels';
    const mat = (m.material = m.material.clone());
    mat.roughness = tire ? 0.96 : 0.69;
    mat.customProgramCacheKey = () => (tire ? 'dust-tire' : 'dust-shell');
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 partPos;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npartPos=position;');
      shader.fragmentShader =
        'varying vec3 partPos;\nfloat dustHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          [
            '#include <color_fragment>',
            'float speck=dustHash(floor(partPos*780.));',
            'float speck2=dustHash(floor(partPos*172.));',
            'float wear=clamp(.15+.4*speck+.3*speck2+.14*sin(110.*partPos.x+57.*partPos.y),0.,1.);',
            'diffuseColor.rgb*=.96+.08*speck+.035*sin(7900.*partPos.y);',
            tire
              ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.119,.056),wear*wear*.70);'
              : 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.22,.113),.26*wear*wear+.34*step(.95,speck)*step(.76,speck2));',
          ].join('\n'),
        );
    };
  });
  const screen = typeof document === 'undefined' ? null : decals(root);
  const front = new T.PerspectiveCamera(75, 4 / 3, 0.006, 60);
  front.position.set(0, 0.115, -0.1526);
  const phone = new T.PerspectiveCamera(52, 16 / 9, 0.008, 50);
  phone.rotation.y = -Math.PI / 2;
  phone.position.set(0.0208, 0.387, -0.031);
  root.add(front, phone);
  return {
    root,
    front,
    phone,
    screen,
    track,
    radius,
    wheelbase,
    update(leftRadians, rightRadians, rockerRadians) {
      rocker.rotation.z = rockerRadians;
      for (const { spin, left } of wheels) spin.rotation.x = -(left ? leftRadians : rightRadians);
    },
  };
}
function decals(root) {
  // Draw the enclosure markings separately so they stay legible at close range.
  function plane(w, h, part, map) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w * mm, h * mm),
      new T.MeshBasicMaterial({ map, toneMapped: false, alphaTest: 0.38 }),
    );
    mesh.userData.part = part;
    root.add(mesh);
    return mesh;
  }
  function paint(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    draw(c, w, h);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  const brand = paint(768, 160, (c, w, h) => {
    c.fillStyle = '#113a2b';
    c.beginPath();
    c.roundRect(0, 0, w, h, 26);
    c.fill();
    c.fillStyle = '#d4f89b';
    c.beginPath();
    c.moveTo(45, 124);
    c.quadraticCurveTo(10, 38, 131, 28);
    c.quadraticCurveTo(133, 123, 58, 113);
    c.lineTo(102, 56);
    c.fill();
    c.font = 'bold 98px Arial';
    c.fillStyle = '#fcfff8';
    c.fillText('GreenGuard', 158, 115);
  });
  const label = plane(84, 17.5, 'esp', brand);
  label.name = 'Deck marking';
  label.rotation.x = -Math.PI / 2;
  label.position.set(0, 0.1515, -0.065);
  const screen = plane(
    148,
    67,
    'phone',
    paint(740, 335, (c, w, h) => {
      c.fillStyle = '#0a1a18';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#355046';
      c.lineWidth = 1;
      for (let x = 0; x < w; x += 34) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, h);
        c.stroke();
      }
      for (let y = 0; y < h; y += 34) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
      c.fillStyle = '#cbef91';
      c.font = 'bold 32px Arial';
      c.fillText('GreenGuard', 26, 53);
      c.font = 'bold 23px Arial';
      c.fillText('MAIZE', 620, 53);
      c.lineWidth = 5;
      c.strokeStyle = '#cbef91';
      for (const x of [25, w - 25])
        for (const y of [96, h - 29]) {
          c.beginPath();
          c.moveTo(x + (x < w / 2 ? 35 : -35), y);
          c.lineTo(x, y);
          c.lineTo(x, y + (y < h / 2 ? 35 : -35));
          c.stroke();
        }
    }),
  );
  screen.name = 'Phone display';
  screen.rotation.y = -Math.PI / 2;
  screen.position.set(0.0045, 0.363, 0.035);
  return screen;
}
