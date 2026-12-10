/* 3D table, camera, controls and sound. Physics lives in physics.js, rules in rules.js. */
{

const $ = id => document.getElementById(id);
const { C, pockets, cushions, clone, strike, step, spinBall } = Pool, R = C.R, PI = Math.PI; let HL = C.HL, HW = C.HW;
const T = window.THREE;
let gl = null;
try { gl = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('msg').textContent = 'This browser could not start 3D graphics. Try another browser, or turn on hardware acceleration.'; }
if (gl) {
// ---------------------------------------------------------------- scene
const lin = h => new T.Color(h).convertSRGBToLinear();
gl.outputEncoding = T.sRGBEncoding; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.0;
gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(); scene.background = lin('#120c0a'); scene.fog = new T.Fog(lin('#120c0a'), 4.5, 9);
const cam = new T.PerspectiveCamera(42, 1, 0.03, 30);
{ // a small lit room that exists only to be reflected in the balls
  const room = new T.Scene(); room.background = lin('#2a1c16');
  const lamp = (x, z, w, d) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ color: new T.Color(9, 8.2, 6.8) })); m.position.set(x, 3, z); m.rotation.x = PI / 2; room.add(m); };
  lamp(-1.6, 0, 1.1, 1); lamp(0, 0, 1.1, 1); lamp(1.6, 0, 1.1, 1);
  const fl = new T.Mesh(new T.PlaneGeometry(12, 12), new T.MeshBasicMaterial({ color: lin('#1b5f80') })); fl.rotation.x = -PI / 2; fl.position.y = -1; room.add(fl);
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(room, 0.02).texture;
}
const hemi = new T.HemisphereLight(lin('#ffe9c8'), lin('#4a6a7a'), 0.2); scene.add(hemi);
const neonL = new T.PointLight(0xffffff, 0, 7, 1.5), neonR = new T.PointLight(0xffffff, 0, 7, 1.5); neonL.position.set(-3.4, 1.1, 0); neonR.position.set(3.4, 1.1, 0); scene.add(neonL, neonR);
const spot = new T.SpotLight(lin('#fff1d6'), 1.08, 12, 0.8, 0.55, 0); spot.position.set(0, 3.1, 0.25); spot.castShadow = true;
spot.shadow.mapSize.set(2048, 2048); spot.shadow.camera.near = 1.5; spot.shadow.camera.far = 5; spot.shadow.bias = -0.0004; spot.shadow.radius = 4; scene.add(spot, spot.target);

const tex = (w, h, f, rx, ry) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); } return t; };
const clothTex = (base, fuzz) => tex(256, 256, (x, w, h) => { x.fillStyle = base; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,20,40'},.05)`; x.fillRect(Math.random() * w, Math.random() * h, 1, 2); } for (let i = 0; i < fuzz; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(255,245,220,.16)' : 'rgba(20,12,5,.16)'; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1); } }, 5, 5), cloth = clothTex('#0b6796', 0);
const woodTex = (base, wear) => tex(512, 512, (x, w, h) => { x.fillStyle = base; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const y = Math.random() * h, a = Math.random() * 0.13; x.strokeStyle = Math.random() < 0.6 ? `rgba(25,5,0,${a})` : `rgba(230,160,100,${a * 0.7})`; x.lineWidth = 0.5 + Math.random() * 2.5; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + 5, w * 0.6, y - 5, w, y); x.stroke(); } for (let i = 0; i < wear; i++) { const a = Math.random() * w, y = Math.random() * h, l = 4 + Math.random() * 26, d = Math.random() * 6.3; x.strokeStyle = Math.random() < 0.6 ? 'rgba(225,180,130,.3)' : 'rgba(0,0,0,.4)'; x.lineWidth = 0.6 + Math.random() * 1.4; x.beginPath(); x.moveTo(a, y); x.lineTo(a + Math.cos(d) * l, y + Math.sin(d) * l); x.stroke(); } }, 1.4, 1.4), wood = woodTex('#43200f', 0);
const plankTex = (hue, sat, lum) => tex(1024, 1024, (x, w, h) => { for (let r = 0; r < 12; r++) for (let k = -1; k < 3; k++) { const l = 44 + Math.random() * 10, px = k * 400 + (r * 173) % 400, py = r * h / 12; x.fillStyle = `hsl(${hue} ${sat}% ${l * lum}%)`; x.fillRect(px, py, 400, h / 12); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 2; x.strokeRect(px, py, 400, h / 12); for (let g = 0; g < 14; g++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.13})`; x.fillRect(px, py + Math.random() * h / 12, 400, 1.5); } } }, 5, 5), planks = plankTex(20, 34, 0.34);
const clothM = new T.MeshStandardMaterial({ map: cloth, roughness: 0.95, envMapIntensity: 0.25, side: T.DoubleSide });
const woodM = new T.MeshStandardMaterial({ map: wood, roughness: 0.3, envMapIntensity: 0.5 });
const blackM = new T.MeshStandardMaterial({ color: lin('#0c0a09'), roughness: 0.75, envMapIntensity: 0.25, side: T.DoubleSide });
let into = scene; const add = (g, m, o = {}) => { const e = new T.Mesh(g, m); e.position.set(o.x || 0, o.y || 0, o.z || 0); e.castShadow = !!o.cast; e.receiveShadow = o.recv !== false; (o.to || into).add(e); return e; };
const flat = e => { e.rotation.x = -PI / 2; return e; };

const INN = 0.05, OUT = 0.155, RH = 0.046;
// marks on the cloth: one picture stretched over the whole bed
const stainM = new T.MeshStandardMaterial({ transparent: true, roughness: 0.95, envMapIntensity: 0.15, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
let BX, BY, bedG, stain, floor, tableG = null;
function buildTable() { // everything whose shape depends on the size of the table
  HL = C.HL; HW = C.HW; if (tableG) { scene.remove(tableG); tableG.traverse(e => e.geometry && e.geometry.dispose()); }
  tableG = new T.Group(); scene.add(tableG); into = tableG;
const bed = new T.Shape(); BX = HL + 0.14; BY = HW + 0.14; // wider than every pocket hole
bed.moveTo(-BX, -BY); bed.lineTo(BX, -BY); bed.lineTo(BX, BY); bed.lineTo(-BX, BY); bed.closePath();
for (const p of pockets) { const h = new T.Path(); h.absarc(p.x, p.y, p.r, 0, PI * 2, true); bed.holes.push(h); }
bedG = new T.ShapeGeometry(bed, 40); flat(add(bedG, clothM));
stain = flat(add(bedG, stainM)); stain.position.y = 0.0003; stain.visible = false; stain.renderOrder = -2;
for (const p of pockets) {
  add(new T.CylinderGeometry(p.r * 1.01, p.r * 0.9, 0.13, 40, 1, true), blackM, { x: p.x, z: -p.y, y: -0.066 });
  flat(add(new T.CircleGeometry(p.r, 32), new T.MeshBasicMaterial({ color: 0x030202 }), { x: p.x, z: -p.y, y: -0.125 }));
  const mid = Math.atan2(p.dy, p.dx), half = p.side ? 1.78 : 1.93;
  add(new T.CylinderGeometry(p.r - 0.0008, p.r - 0.0008, RH + 0.01, 40, 1, true, mid - half + PI / 2, half * 2), blackM, { x: p.x, z: -p.y, y: (RH - 0.01) / 2 });
  flat(add(new T.RingGeometry(p.r - 0.001, p.r + 0.016, 40, 1, mid - half, half * 2), blackM, { x: p.x, z: -p.y, y: RH + 0.0015 }));
}
for (const c of cushions) { // each cushion: sloped top, undercut nose, angled jaws
  const mx = (c[1][0] + c[2][0]) / 2, my = (c[1][1] + c[2][1]) / 2, long = Math.abs(c[1][1] - c[2][1]) < 1e-6, ox = long ? 0 : Math.sign(mx) * 0.013, oy = long ? Math.sign(my) * 0.013 : 0;
  const v = (p, y, u) => [p[0] + (u ? ox : 0), y, -(p[1] + (u ? oy : 0))], P = [v(c[0], RH), v(c[1], 0.037), v(c[2], 0.037), v(c[3], RH)], Q = [v(c[0], 0), v(c[1], 0, 1), v(c[2], 0, 1), v(c[3], 0)];
  const quad = (a, b, d, e) => [a, b, d, a, d, e], tri = [...quad(P[0], P[1], P[2], P[3]), ...quad(P[1], Q[1], Q[2], P[2]), ...quad(P[0], Q[0], Q[1], P[1]), ...quad(P[2], Q[2], Q[3], P[3])];
  // wind every face outward (up, or toward the middle of the table)
  for (let i = 0; i < tri.length; i += 3) { const [a, b, d] = [tri[i], tri[i + 1], tri[i + 2]].map(q => new T.Vector3(...q)), n = b.clone().sub(a).cross(d.clone().sub(a)), want = i < 6 ? new T.Vector3(0, 1, 0) : i < 12 ? new T.Vector3(-mx, 0, my) : a.clone().sub(new T.Vector3(mx, 0, -my)).setY(0); if (n.dot(want) < 0) [tri[i + 1], tri[i + 2]] = [tri[i + 2], tri[i + 1]]; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tri.flat(), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(tri.flatMap(q => [q[0], q[2] + q[1]]), 2)); g.computeVertexNormals();
  add(g, clothM, { cast: true });
}
const roundRect = (o, x, y, r) => { o.moveTo(-x + r, -y); o.lineTo(x - r, -y); o.absarc(x - r, -y + r, r, -PI / 2, 0, false); o.lineTo(x, y - r); o.absarc(x - r, y - r, r, 0, PI / 2, false); o.lineTo(-x + r, y); o.absarc(-x + r, y - r, r, PI / 2, PI, false); o.lineTo(-x, -y + r); o.absarc(-x + r, -y + r, r, PI, PI * 1.5, false); return o; };
{ // rail tops with the pocket cut-outs
  const s = roundRect(new T.Shape(), HL + OUT, HW + OUT, 0.06), h = new T.Path(), X = HL + INN, Y = HW + INN;
  const arc = (p, x0, y0, x1, y1) => { h.lineTo(x0, y0); h.absarc(p.x, p.y, p.r, Math.atan2(y0 - p.y, x0 - p.x), Math.atan2(y1 - p.y, x1 - p.x), false); };
  const d = Math.sqrt(0.06 * 0.06 - 0.024 * 0.024), cx = HL + 0.026 - d, cy = HW + 0.026 - d, sx = Math.sqrt(0.058 * 0.058 - 0.013 * 0.013), at = (x, y) => pockets.find(p => Math.sign(Math.round(p.x)) === x && Math.sign(p.y) === y);
  h.moveTo(X, 0); arc(at(1, 1), X, cy, cx, Y); arc(at(0, 1), sx, Y, -sx, Y); arc(at(-1, 1), -cx, Y, -X, cy); arc(at(-1, -1), -X, -cy, -cx, -Y); arc(at(0, -1), -sx, -Y, sx, -Y); arc(at(1, -1), cx, -Y, X, -cy); h.lineTo(X, 0);
  s.holes.push(h);
  flat(add(new T.ExtrudeGeometry(s, { depth: RH - 0.005, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelOffset: -0.005, bevelSegments: 3, curveSegments: 24 }), woodM, { cast: true, y: 0 }));
  const a = roundRect(new T.Shape(), HL + OUT - 0.006, HW + OUT - 0.006, 0.056), b = roundRect(new T.Path(), BX, BY, 0.047); a.holes.push(b);
  flat(add(new T.ExtrudeGeometry(a, { depth: 0.2, bevelEnabled: false, curveSegments: 16 }), woodM, { cast: true, y: -0.202 }));
  for (const x of [0.22 - HL, HL - 0.22]) for (const z of [0.155 - HW, HW - 0.155]) add(new T.CylinderGeometry(0.085, 0.055, 0.6, 24), woodM, { x, z, y: -0.48, cast: true });
  if (!floor) floor = flat(add(new T.PlaneGeometry(24, 24), new T.MeshStandardMaterial({ map: planks, roughness: 0.55, envMapIntensity: 0.12 }), { y: -0.78, to: scene }));
  const pearl = new T.MeshStandardMaterial({ color: lin('#fff6e2'), roughness: 0.25 }), dia = (x, y) => { const e = flat(add(new T.CircleGeometry(0.0085, 4), pearl, { x, z: -y, y: RH + 0.0008 })); e.scale.set(x > HL || x < -HL ? 1.5 : 0.8, x > HL || x < -HL ? 0.8 : 1.5, 1); };
  for (let i = 1; i < 8; i++) if (i !== 4) for (const y of [-1, 1]) dia(-HL + i * HL / 4, y * (HW + 0.105));
  for (let i = 1; i < 4; i++) for (const x of [-1, 1]) dia(x * (HL + 0.105), -HW + i * HW / 2);
  const mark = new T.MeshBasicMaterial({ color: lin('#d9eef7'), transparent: true, opacity: 0.45 });
  flat(add(new T.CircleGeometry(0.007, 20), mark, { x: HL / 2, y: 0.0006, recv: false })); flat(add(new T.PlaneGeometry(0.003, HW * 2), mark, { x: -HL / 2, y: 0.0006, recv: false }));
}
  into = scene;
}
buildTable();
// balls
const HUE = ['#f5ecd8', '#f2b705', '#1547b8', '#cf1f26', '#55208f', '#ee6a10', '#0b7a43', '#7a1420', '#131313'], hue = id => HUE[id > 8 ? id - 8 : id];
const ballTex = id => tex(1024, 512, (x, w, h) => {
  x.fillStyle = id > 8 ? '#0d0d0f' : id ? hue(id) : '#f6eedb'; x.fillRect(0, 0, w, h);
  if (id > 8) { x.fillStyle = hue(id); x.fillRect(0, h * 0.29, w, h * 0.42); }
  if (!id) { x.fillStyle = '#c3272b'; for (const [u, v] of [[0.125, 0.5], [0.375, 0.5], [0.625, 0.5], [0.875, 0.5], [0.25, 0.27], [0.75, 0.27], [0.25, 0.73], [0.75, 0.73]]) { x.beginPath(); x.ellipse(u * w, v * h, v === 0.5 ? 15 : 20, 15, 0, 0, 7); x.fill(); } return; }
  for (const u of [0.25, 0.75]) { x.fillStyle = '#fffaf0'; x.beginPath(); x.arc(u * w, h / 2, 70, 0, 7); x.fill(); x.fillStyle = '#111'; x.font = '700 92px "Barlow Condensed",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(id, u * w, h / 2 + 5); if (id === 6 || id === 9) x.fillRect(u * w - 20, h / 2 + 42, 40, 7); }
});
const sph = new T.SphereGeometry(R, 48, 32), blob = tex(64, 64, x => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(0.45, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const meshes = []; for (let id = 0; id < 16; id++) {
  const m = add(sph, new T.MeshPhysicalMaterial({ map: ballTex(id), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.55 }), { cast: true });
  m.shade = flat(add(new T.PlaneGeometry(R * 2.7, R * 2.7), new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }), { recv: false })); m.shade.position.y = 0.001; meshes.push(m);
}
// cue
const cue = new T.Group(); cue.rotation.order = 'YZX'; scene.add(cue);
{ let x = 0; const part = (l, r0, r1, col, ro) => { const g = new T.CylinderGeometry(r0, r1, l, 24); g.rotateZ(-PI / 2); g.translate(x - l / 2, 0, 0); x -= l; add(g, new T.MeshStandardMaterial({ color: lin(col), roughness: ro, envMapIntensity: 0.6 }), { to: cue, cast: true }); };
  part(0.007, 0.0055, 0.0062, '#2d8fc4', 0.9); part(0.022, 0.0063, 0.0064, '#f6efdf', 0.3); part(0.7, 0.0064, 0.0105, '#dcb377', 0.35); part(0.02, 0.0108, 0.011, '#e9dfc6', 0.2); part(0.3, 0.011, 0.0128, '#4a170f', 0.25); part(0.3, 0.0128, 0.0142, '#1b1b1f', 0.8); part(0.12, 0.0142, 0.0148, '#4a170f', 0.25); }
// the name, printed on the cloth
const brandTex = () => tex(1024, 200, x => { x.clearRect(0, 0, 1024, 200); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 150px "Barlow Condensed","Arial Narrow",sans-serif'; const t = 'ColorBall Pool', w = x.measureText(t).width; x.fillText(t, 490, 108); x.font = '700 92px "Barlow Condensed","Arial Narrow",sans-serif'; x.textAlign = 'left'; x.fillText('™', 490 + w / 2 + 6, 70); });
const brand = flat(add(new T.PlaneGeometry(0.82, 0.16), new T.MeshBasicMaterial({ map: brandTex(), transparent: true, opacity: 0.6, depthWrite: false }), { recv: false })); brand.position.y = 0.0007; brand.renderOrder = -1;
// aiming lines: ribbons lying on the cloth
const ribbon = (op, w) => { const m = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, depthWrite: false, side: T.DoubleSide })); m.frustumCulled = false; m.wide = w; scene.add(m); return m; };
const lnCue = ribbon(0.85, 0.0045), lnAfter = ribbon(0.45, 0.004), lnObj = ribbon(0.85, 0.0045);
const rings = pockets.map(p => flat(add(new T.RingGeometry(p.r + 0.004, p.r + 0.016, 48), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), { x: p.x, z: -p.y, y: RH + 0.004, recv: false })));
const callRing = flat(add(new T.RingGeometry(R * 1.12, R * 1.5, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }), { y: 0.0028, recv: false })); callRing.visible = false;
const lagRing = flat(add(new T.RingGeometry(R * 0.75, R * 1.15, 40), new T.MeshBasicMaterial({ color: 0xffe84d, transparent: true, opacity: 0.95, depthWrite: false }), { y: 0.0028, recv: false })); lagRing.visible = false; // where the first player's lag stopped
const ghost = flat(add(new T.RingGeometry(R - 0.003, R, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }), { y: 0.003, recv: false }));
function setRibbon(m, pts) {
  m.visible = pts.length > 1; if (!m.visible) return; const pos = [], idx = [];
  pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * m.wide / 2, ny = (b[0] - a[0]) / l * m.wide / 2; pos.push(p[0] + nx, 0.0025, -p[1] - ny, p[0] - nx, 0.0025, -p[1] + ny); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  m.geometry.dispose(); m.geometry = new T.BufferGeometry(); m.geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); m.geometry.setIndex(idx);
}
// ---------------------------------------------------------------- the tables: what each one looks like (how it plays is in physics.js)
const LOOKS = {
  pro: { name: 'Tournament', cloth: '#0b6796', wood: ['#43200f', 0], floor: [20, 34, 0.34], bg: '#120c0a', spot: '#fff1d6', power: 1.08, hemi: 0.2 },
  home: { name: 'Home', cloth: '#14693f', wood: ['#7a4a22', 0], floor: [32, 42, 0.62], bg: '#2b2118', spot: '#ffe6bd', power: 1.12, hemi: 0.34, wall: 'home' },
  bar: { name: 'Dive bar', cloth: '#356074', wood: ['#1e1512', 260], floor: [24, 18, 0.22], bg: '#0b0708', spot: '#ffd9a0', power: 0.98, hemi: 0.13, wall: 'bar', neon: ['#ff2d55', '#25c4ff'] },
  old: { name: 'Old basement', cloth: '#7d6a2f', wood: ['#5a3314', 120], floor: [14, 26, 0.3], bg: '#1a120b', spot: '#ffdca6', power: 1.0, hemi: 0.24, wall: 'old' }
};
const FELT = { new: 'new', mid: 'broken in', worn: 'worn', dirty: 'dirty' };
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const dice = n => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
const stainTex = f => { // drawn bed-sized: wear tracks, chalk, burns, rings
  const t = tex(2048, 1170, (x, w, h) => {
    const r = dice(f === 'dirty' ? 77 : 31), px = v => (v + BX) / (2 * BX) * w, py = v => (BY - v) / (2 * BY) * h, m = w / (2 * BX), dirty = f === 'dirty';
    const smudge = (a, b, rad, col, al) => { const g = x.createRadialGradient(px(a), py(b), 0, px(a), py(b), rad * m); g.addColorStop(0, `rgba(${col},${al})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(px(a) - rad * m, py(b) - rad * m, 2 * rad * m, 2 * rad * m); };
    const pale = '235,225,195', brown = '42,26,12', chalk = '120,190,230';
const k = dirty ? 1 : 0.75, foot = HL / 2, head = -HL / 2;
    smudge(foot + 0.1, 0, 0.26, pale, 0.3 * k); for (let q = 0; q < 5; q++) for (let n = 0; n <= q; n++) { const a = foot + q * 2 * R * 0.866, b = (n - q / 2) * 2 * R; smudge(a, b, 0.05, pale, 0.16 * k); smudge(a, b, 0.009, pale, 0.5 * k); } // the rack, with a dimple under every ball
    smudge(foot, 0, 0.03, pale, 0.6 * k); for (let q = 0; q < 9; q++) smudge(head + (r() - 0.6) * 0.1, (q / 8 - 0.5) * 0.46, 0.07 + r() * 0.05, pale, 0.13 * k); smudge(head, 0, 0.3, pale, 0.16 * k); smudge(head, 0, 0.12, pale, 0.14 * k); // where the cue ball is broken from
    for (let q = 0; q < 9; q++) smudge(head + (r() - 0.6) * 0.12, (q / 8 - 0.5) * 0.36 + (r() - 0.5) * 0.04, 0.005 + r() * 0.005, '30,20,12', 0.4 * k); // friction burns off the break
    smudge((head + foot) / 2, 0, 0.3, pale, 0.09 * k); // where every rack and break has been
    for (let i = 0; i < (dirty ? 26 : 22); i++) smudge((r() - 0.5) * 2.4, (r() - 0.5) * 1.2, 0.05 + r() * 0.22, r() < 0.6 ? brown : pale, 0.03 + r() * (dirty ? 0.06 : 0.05));
    for (const p of pockets) smudge(p.ax, p.ay, 0.16, brown, dirty ? 0.3 : 0.25); // hands and grime by the pockets
    x.lineCap = 'round'; for (let i = 0; i < (dirty ? 44 : 24); i++) { const a = -HL / 2 + r() * 0.3, b = (r() - 0.5) * 0.3, d = (r() - 0.5) * 0.5, l = 0.2 + r() * 0.9; x.strokeStyle = `rgba(${pale},${0.03 + r() * 0.07})`; x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(px(a), py(b)); x.lineTo(px(a + Math.cos(d) * l), py(b + Math.sin(d) * l)); x.stroke(); }
    if (!dirty) return;
    for (let i = 0; i < 2; i++) { const a = (r() - 0.5) * 2.2, b = (r() < 0.5 ? -1 : 1) * (0.3 + r() * 0.3); x.strokeStyle = `rgba(${brown},${0.22 + r() * 0.2})`; x.lineWidth = 3 + r() * 3; x.beginPath(); x.ellipse(px(a), py(b), 0.036 * m, 0.036 * m, 0, r() * 6, r() * 6 + 4.5); x.stroke(); } // glasses
    smudge(0.4, -0.3, 0.11, brown, 0.22); // an old spill
    for (let i = 0; i < 22; i++) smudge((r() - 0.5) * 2.5, (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.13), 0.01 + r() * 0.035, chalk, 0.14 + r() * 0.16);
  });
  t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.repeat.set(1 / (2 * BX), 1 / (2 * BY)); t.offset.set(0.5, 0.5); return t;
};
// the room around the table: four plain walls, with a picture on them
const wallArt = {
  home: (x, w, h) => { x.fillStyle = '#6f5a41'; x.fillRect(0, 0, w, h); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.5, 'rgba(0,0,0,.05)'); g.addColorStop(1, 'rgba(0,0,0,.4)'); x.fillStyle = '#d8cdb8'; x.fillRect(0, h * 0.66, w, h * 0.34); for (let i = 0; i < 8; i++) { x.strokeStyle = '#a4977f'; x.lineWidth = 4; x.strokeRect(i * w / 8 + 14, h * 0.7, w / 8 - 28, h * 0.24); } x.fillStyle = '#efe6d3'; x.fillRect(0, h * 0.645, w, 12); for (const [u, c] of [[0.2, '#34516b'], [0.5, '#7b3b2c'], [0.8, '#3d5a3a']]) { x.fillStyle = '#2c1c10'; x.fillRect(u * w - 74, h * 0.3, 148, 110); x.fillStyle = '#efe7d6'; x.fillRect(u * w - 64, h * 0.3 + 10, 128, 90); x.fillStyle = c; x.fillRect(u * w - 46, h * 0.3 + 24, 92, 62); } x.fillStyle = g; x.fillRect(0, 0, w, h); },
  bar: (x, w, h, neon) => { x.fillStyle = '#170d0b'; x.fillRect(0, 0, w, h); for (let r = 0; r * 22 < h; r++) for (let k = -1; k < w / 56; k++) { x.fillStyle = `hsl(${8 + Math.random() * 10} 38% ${9 + Math.random() * 6}%)`; x.fillRect(k * 56 + (r % 2) * 28 + 1.5, r * 22 + 1.5, 53, 19); } x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.lineJoin = 'round'; const sign = (t, u, v, sz, c) => { x.font = `700 ${sz}px "Barlow Condensed","Arial Narrow",sans-serif`; x.shadowColor = c; for (const [b, l, a] of [[60, 9, 0.5], [26, 6, 0.9], [8, 3, 1]]) { x.shadowBlur = b; x.lineWidth = l; x.globalAlpha = a; x.strokeStyle = c; x.strokeText(t, u * w, v * h); } x.shadowBlur = 0; x.globalAlpha = 1; x.lineWidth = 2; x.strokeStyle = '#fff'; x.strokeText(t, u * w, v * h); }; sign('COLD DRINKS', 0.33, 0.82, 70, neon); sign('OPEN LATE', 0.66, 0.82, 70, '#ffb020'); sign('BILLIARDS', 0.5, 0.4, 90, '#7dff6a'); },
  old: (x, w, h) => { for (let i = 0; i < 24; i++) { x.fillStyle = `hsl(${24 + Math.random() * 6} 42% ${15 + Math.random() * 5}%)`; x.fillRect(i * w / 24, 0, w / 24, h); x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(i * w / 24, 0, 4, h); for (let k = 0; k < 12; k++) { x.fillStyle = `rgba(10,4,0,${Math.random() * 0.2})`; x.fillRect(i * w / 24 + Math.random() * w / 24, 0, 1.5, h); } } x.fillStyle = '#100a06'; x.fillRect(w * 0.42, h * 0.28, w * 0.16, h * 0.34); x.fillStyle = '#c9a55a'; x.beginPath(); x.arc(w * 0.5, h * 0.45, 62, 0, 7); x.fill(); for (let i = 0; i < 20; i++) { x.fillStyle = i % 2 ? '#1b1b1b' : '#e7dcc0'; x.beginPath(); x.moveTo(w * 0.5, h * 0.45); x.arc(w * 0.5, h * 0.45, 54, i * PI / 10, (i + 1) * PI / 10); x.fill(); } x.fillStyle = '#8f1d1d'; x.beginPath(); x.arc(w * 0.5, h * 0.45, 7, 0, 7); x.fill(); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(0.5, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
};
const walls = new T.Group(); scene.add(walls);
for (let i = 0; i < 4; i++) { const side = i % 2, e = add(new T.PlaneGeometry(side ? 11 : 9, 3.6), new T.MeshBasicMaterial({ fog: false }), { to: walls, recv: false, y: 1.02, x: side ? 0 : i ? -5.5 : 5.5, z: side ? (i === 1 ? 4.5 : -4.5) : 0 }); e.rotation.y = side ? (i === 1 ? PI : 0) : i ? PI / 2 : -PI / 2; }
let shown = '';
function applyTable() { // make the physics and the look match the game being played
  const t = Pool.setTable(g.tb), key = JSON.stringify(t); if (key === shown) return; const changed = shown !== ''; shown = key; g.tb = t; dirty = true;
  if (HL !== C.HL) { buildTable(); rings.forEach((m, i) => { m.position.x = pockets[i].x; m.position.z = -pockets[i].y; }); }
  const k = LOOKS[t.id], d = { new: 0, mid: 0, worn: 0.16, dirty: 0.24 }[t.f];
  clothM.map = once('c' + t.id + t.f, () => t.id === 'pro' && t.f === 'mid' ? cloth : clothTex(mix(t.f === 'new' && t.id === 'pro' ? '#0a72a8' : k.cloth, '#5b5340', d), { new: 0, mid: 0, worn: 900, dirty: 1300 }[t.f])); woodM.map = once('w' + t.id, () => t.id === 'pro' ? wood : woodTex(...k.wood)); woodM.roughness = t.id === 'bar' || t.id === 'old' ? 0.55 : 0.3; floor.material.map = once('f' + t.id, () => t.id === 'pro' ? planks : plankTex(...k.floor));
  stain.visible = t.f === 'worn' || t.f === 'dirty'; if (stain.visible) stainM.map = once('s' + t.f + HL, () => stainTex(t.f)); stainM.needsUpdate = clothM.needsUpdate = woodM.needsUpdate = floor.material.needsUpdate = true;
  scene.background.copy(lin(k.bg)); scene.fog.color.copy(lin(k.bg)); spot.color.copy(lin(k.spot)); spot.intensity = k.power; hemi.intensity = k.hemi;
  neonL.intensity = neonR.intensity = k.neon ? 0.5 : 0; if (k.neon) { neonL.color.copy(lin(k.neon[1])); neonR.color.copy(lin(k.neon[0])); }
  walls.visible = !!k.wall; if (k.wall) walls.children.forEach((e, i) => { const c = k.neon && k.neon[i % 2]; e.material.map = once('wall' + k.wall + (c || ''), () => tex(1536, 512, (x, w, h) => wallArt[k.wall](x, w, h, c))); e.material.needsUpdate = true; });
  brand.material.opacity = { new: 0.6, mid: 0.6, worn: 0.4, dirty: 0.3 }[t.f]; const grime = t.f === 'dirty' ? 0.7 : t.f === 'worn' ? 0.4 : 0;
  meshes.forEach(m => { m.material.color.setRGB(1 - 0.1 * grime, 1 - 0.14 * grime, 1 - 0.24 * grime); m.material.roughness = 0.14 + 0.22 * grime; m.material.clearcoat = 1 - 0.6 * grime; });
}
const tableName = t => LOOKS[t.id].name + (t.f === Pool.TABLES[t.id].felt ? '' : ', ' + FELT[t.f] + ' felt');
const ABOUT = { pro: 'The original: dead level, lively cushions.', home: 'Clean and well kept. Close to level, with slightly softer cushions.', bar: 'A 7-foot table with soft cushions, a subtle lean, and sometimes one nearly dead rail.', old: 'Tired cushions and the most lean. Slow balls drift, so watch where they go.' };
const PLAYS = { new: 'New felt is slick and fast: the ball slides, then rolls a long way.', mid: 'Broken-in felt plays at normal speed.', worn: 'Worn felt is a little slow.', dirty: 'Dirty felt is slow and grabby, spin dies sooner, and grubby balls cling.' };
// ---------------------------------------------------------------- game state
let g = Rules.fresh('r', 'cpu', 'medium'), pick = { mode: 'r', opp: 'medium', lv0: '1', lv1: '1', race: '12', table: 'pro', felt: 'mid', prac: 'r' };
const called = () => g.mode === 'c' || g.mode === 'r', setup = () => ({ lv: [+pick.lv0, +pick.lv1], pro: +pick.race, tb: { id: pick.table, f: pick.felt, s: Math.floor(Math.random() * 1000) } }), HOW = ['Calls colors', 'Calls pockets', 'Calls both balls'];
let phase = 'aim', ang = 0, power = 0, tip = { a: 0, b: 0 }, tilt = 0, guide = 2, top = false, sound = true, dirty = true, before = [], msgFoul = false;
let held = false, side = false, look = false, reframe = false, zm = 1, pan = { x: 0, y: 0 }, sYaw = 0, sPitch = 0.5, sDist = 2, camD = 2;
let aimed = 0, sel = 0, pitch = 0.4, dist = 1.35, orbit = 0, topMemo = null, cpu = null, swing = null, acc = 0, seen = 0, slow = 0, lastV = 0;
const falling = new Map(), maxV = 9.6;
const speedOf = p => g.lag ? 0.5 + p * 4.5 : 0.15 + Math.pow(p, 1.8) * (maxV - 0.15);
const cueBall = () => g.w.balls[0], isCpu = () => g.opp === 'cpu' && g.turn === 1 && g.mode !== 'p', canAim = () => phase === 'aim' && !isAway() && !$('menu').classList.contains('show');
const name = t => g.mode === 'p' ? 'Practice' : net ? (t === net.seat ? 'You' : net.opp) : g.opp === 'cpu' ? (t ? 'Computer' : 'You') : (g.mode === 'c' ? 'Team ' : 'Player ') + (t + 1);

function icons(ids) { return ids.map(id => { const c = hue(id); return id > 8 ? `<span class="bi" style="background:linear-gradient(#0d0d0f 24%,${c} 24% 76%,#0d0d0f 76%);box-shadow:0 0 0 1px #8a7f70"><i>${id}</i></span>` : `<span class="bi" style="background:${c}"><i>${id}</i></span>`; }).join(''); }
function hud() {
  statsUI();
  const on = Rules.onTable(g.w);
  for (const t of [0, 1]) {
    const el = $('p' + t); el.style.visibility = g.mode === 'p' && t ? 'hidden' : ''; el.classList.toggle('on', g.turn === t && !g.over && g.mode !== 'p'); el.children[0].textContent = name(t);
    const grp = g.groups[t]; let h;
    if (g.mode === 'p') h = `${g.potted} potted in ${g.shots} shot${g.shots === 1 ? "" : "s"}`;
    else if (called()) h = '';
    else if (g.mode === '9') h = on.length ? 'Ball on: ' + icons([Math.min(...on)]) : '';
    else if (!grp) h = g.broken ? 'Open table' : 'To break'; else { const own = on.filter(i => Rules.type(i) === grp); h = icons(own.length ? own : on.includes(8) ? [8] : []); }
    if (g.mode === 'c') { const own = on.filter(i => Rules.color(i) === g.color[t]); el.children[0].textContent = name(t) + ': ' + g.score[t]; h = !g.broken ? (g.turn === t ? 'To break' : 'Waiting') : own.length ? 'On ' + Rules.COLORS[g.color[t]] + ' ' + icons(own) : 'Any color'; }
    else if (g.mode === 'r') { el.children[0].textContent = `${name(t)}: ${g.score[t]} of ${g.tgt[t]}`; const k = g.turn === t ? g.chain ? [g.chain] : g.pend : []; h = !g.broken && g.turn === t ? 'To break' : k.length ? (g.chain ? 'Finish ' : 'Can claim ') + icons(on.filter(i => k.includes(Rules.color(i)))) : HOW[g.lv[t]]; }
    else if (!g.broken && g.mode !== 'p') h = g.turn === t ? 'To break' : 'Waiting'; if (g.lag) { el.children[0].textContent = name(t); const d = g.lag.d[t]; h = d !== null ? d > 90 ? 'Lag missed' : inches(d) + ' away' : g.turn === t ? 'Lagging' : 'Waiting'; } el.children[1].innerHTML = h;
  }
}
// ---- innings and stats: a small button that opens a sheet like the scoreboard's
let shotMs = 0, lastSec = '';
const mmss = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const inningNo = () => { const e = g.log[g.log.length - 1], n = g.log.filter(x => x.p === g.turn).length; return Math.max(1, e && e.p === g.turn ? n : g.over ? n : n + 1); };
function statsTime(dt) {
  if (!g.over && !$('menu').classList.contains('show')) { g.ms += dt * 1000; if (phase === 'aim') shotMs += dt * 1000; }
  const k = [mmss(g.ms), mmss(shotMs), inningNo(), !!g.lag].join(); if (k === lastSec) return; lastSec = k;
  $('bstat').textContent = g.lag ? 'Lag' : `Inning ${inningNo()}, ${mmss(g.ms)}`; if (!$('stats').hidden) { $('stg').textContent = mmss(g.ms); $('sts').textContent = mmss(shotMs); $('sti').textContent = inningNo(); }
}
function statsUI() {
  $('bstat').style.display = g.mode === 'p' ? 'none' : ''; if ($('stats').hidden) return;
  const rows = [0, 1].map(p => g.log.filter(e => e.p === p)), last = g.log[g.log.length - 1], cols = Math.max(6, rows[0].length + 1, rows[1].length + 1), st = [0, 1].map(p => Rules.stats(g, p)), e8 = g.mode === '8';
  const who = [0, 1].map(p => name(p).replace(/[&<>"]/g, '')), cell = (p, i) => { const e = rows[p][i], now = !g.over && g.turn === p && i === (last && last.p === p ? rows[p].length - 1 : rows[p].length); return `<td class="${now ? 'now' : ''}${e && !e.n && e.f ? ' foul' : ''}">${e ? (!e.n && e.f ? 'F' : e.n) : ''}</td>`; };
  $('sheet').innerHTML = `<table><thead><tr><th>Inning</th>${Array.from({ length: cols }, (_, i) => `<th>${i + 1}</th>`).join('')}</tr></thead><tbody>${[0, 1].map(p => `<tr><th>${who[p]}</th>${Array.from({ length: cols }, (_, i) => cell(p, i)).join('')}</tr>`).join('')}</tbody></table>`;
  const line = (t, f) => `<tr><th>${t}</th><td>${f(st[0])}</td><td>${f(st[1])}</td></tr>`;
  $('sums').innerHTML = `<table><thead><tr><th></th><th>${who[0]}</th><th>${who[1]}</th></tr></thead><tbody>` + (e8 ? '' : line('Points', s => s.total)) + line('Balls sunk', s => s.balls) + line('Shots made', s => s.shots ? `${s.made} of ${s.shots} (${Math.round(100 * s.made / s.shots)}%)` : '0') + line('Best inning', s => s.best) + line('Average inning', s => s.avg.toFixed(2)) + line('Fouls', s => s.fouls) + '</tbody></table>';
  const n = $('sheet').querySelector('.now'); if (n) $('sheet').scrollLeft = Math.max(0, n.offsetLeft - $('sheet').clientWidth + 90); lastSec = '';
}
function showStats(v) { $('stats').hidden = !v; $('bstat').setAttribute('aria-expanded', v); if (v) { openPanel(''); statsUI(); } }
let msgT = 0, panel = '', panelT = 0, wantPad = false;
const HOLD = { spin: 12000, more: 8000, cams: 6000 };
function fadeMsg() { clearTimeout(msgT); $('msg').classList.remove('old'); msgT = setTimeout(() => { if (g.over || (g.inHand && !isAway() && g.mode !== 'p')) fadeMsg(); else $('msg').classList.add('old'); }, 6000); }
function openPanel(p) { // one drawer open at a time; it closes itself when left alone
  if (p && !$('stats').hidden) showStats(false); if (p !== panel) { panel = p; for (const k of ['spin', 'more', 'cams']) { $('hud').classList.toggle('p-' + k, p === k); $('b' + k).setAttribute('aria-expanded', p === k); } }
  clearTimeout(panelT); if (p) panelT = setTimeout(() => { if (p === 'cams' && look) openPanel(p); else openPanel(''); }, HOLD[p]); }
function tidy() { // clear the screen while a shot is being lined up or played
  const away = isAway() && !g.over, c = $('hud').classList; c.toggle('quiet', phase === 'roll' || (phase === 'swing' && !away) || (phase === 'aim' && (power > 0.02 || !!(drag && drag.moved > 6)))); c.toggle('away', away); }
function say(s, foul) { fadeMsg(); $('msg').textContent = s; $('msg').classList.toggle('foul', !!foul); }
const inches = d => { const v = Math.round(d * 39.37 * 10) / 10; return v + (v === 1 ? ' inch' : ' inches'); };
function prompt(prefix) {
  const me = g.opp === 'cpu' && g.mode !== 'p' ? (isCpu() ? 'Computer' : 'You') : name(g.turn); let s;
  if (isCpu()) s = 'Computer is lining up a shot';
  else if (isRemote()) s = net.opp + ' is lining up a shot';
  else if (g.lag) s = (me === 'You' ? '' : me + ': ') + (g.turn ? 'Now lag: hit the far rail and roll back as close to this end as you can' : 'Lag for the break: hit the far rail and roll back. Closest to this end breaks');
  else if (!g.broken) s = 'Drag to aim, then pull the cue down and let go to break';
  else if (g.inHand) s = (g.mode === 'p' ? '' : me + (me === 'You' ? ' have' : ' has') + ' ball in hand. ') + 'Drag the cue ball to place it' + (g.mode === 'p' ? ', or line up any ball' : g.mode === 'c' ? ', then shoot ' + (g.color[g.turn] ? Rules.COLORS[g.color[g.turn]] : 'any color') : g.mode === 'r' ? ', then pick any color' : '');
  else if (g.mode === 'r') s = (me === 'You' ? '' : me + ': ') + (g.chain ? 'Sink the other ' + Rules.COLORS[g.chain] + ' for a point' : g.pend.length ? 'Sink ' + g.pend.map(k => Rules.COLORS[k]).join(' or ') + ' for a point, or switch color' : 'Pick a color or a rock') + ['. Aim at it and shoot', '. Tap the ball you want, then its pocket', g.lock ? '. Your call stands' : '. Tap each ball, then its pocket'][g.lv[g.turn]];
  else if (g.mode === 'c') { const k = g.color[g.turn]; s = (me === 'You' ? 'Your' : me + ',') + (g.left === 2 ? ' first' : ' second') + ' shot: ' + (k ? Rules.COLORS[k] + (Rules.onTable(g.w).some(i => Rules.rogue(g, Rules.onTable(g.w), i)) ? ' or a rogue' : '') : 'any color') + '. Aim, then tap a pocket to call it'; }
  else s = g.mode === 'p' ? 'Line up any ball' : me === 'You' ? 'Your shot' : me + ' to shoot';
  say(prefix ? prefix + '. ' + s : s, msgFoul);
}
// ---- calling shots (Colors)
const byColor = () => g.mode === 'r' && g.lv[g.turn] === 0;
const calling = () => called() && g.broken && phase === 'aim' && !g.over;
const comboing = () => g.mode === '8' && g.broken && phase === 'aim' && !g.over; // 8-ball: only combos are called
const comboIds = () => Rules.targets({ ...g, call: [] }).filter(i => i !== 8);
const callText = () => g.mode === '8' ? g.call.map(c => 'a combo on the ' + c.id).join('') : g.call.map(c => c.p < 0 ? Rules.COLORS[Rules.color(c.id)] : `the ${c.id} in the ${POCKET[c.p]}`).join(' and ');
const POCKET = ['bottom left corner', 'top left corner', 'bottom right corner', 'top right corner', 'bottom side', 'top side'];
function callBalls() { // the pair the shooter is on, or the pair of whatever is being aimed at
  const on = Rules.onTable(g.w), legal = Rules.targets({ ...g, call: [] }), k = g.mode === 'r' && g.chain ? g.chain : legal.includes(sel) ? Rules.color(sel) : g.call.length ? Rules.color(g.call[0].id) : legal.includes(aimed) ? Rules.color(aimed) : g.color[g.turn]; return on.filter(i => Rules.color(i) === k);
}
function active() { const c = callBalls(); return c.includes(sel) ? sel : c.includes(aimed) ? aimed : c[0] || 0; }
let callKey = '', tray = false;
function selectBall(id) { // call this ball, whatever the cue ball is aimed at
  if (!calling() || isAway()) return; const legal = Rules.targets({ ...g, call: [] });
  if (g.lock) return say('Your call stands: ' + callText(), true);
  if (!legal.includes(id)) { if (g.mode === 'r' && g.chain) say('Finish the other ' + Rules.COLORS[g.chain] + ' first', true); return; }
  if (sel === id || g.call.some(c => c.id === id)) wantPad = true; sel = id; tray = false; if (byColor()) g.call = [{ id, p: -1 }]; else if (g.call.length && Rules.color(g.call[0].id) !== Rules.color(id)) g.call = [];
  dirty = true; callKey = ''; callUI(); say(byColor() ? `Calling ${Rules.COLORS[Rules.color(id)]}. Hit it straight or off another ball` : `Calling the ${id}. Tap its pocket, then aim at any ball`);
}
function ballAt(x, y, reach) { // the ball nearest this point on the screen
  let best = null; const v = new T.Vector3(); for (const b of g.w.balls) if (b.on && b.id) { v.set(b.x, R, -b.y).project(cam); if (v.z > 1) continue; const d = Math.hypot((v.x + 1) / 2 * innerWidth - x, (1 - v.y) / 2 * innerHeight - y); if (d < reach && (!best || d < best.d)) best = { d, id: b.id }; }
  return best;
}
function callUI() {
  $('hud').classList.toggle('picking', tray && (calling() || comboing()) && !isAway()); // the ball list gets the screen to itself
  if (g.mode === 'p') return practiceUI();
  if (comboing()) return comboUI();
  const on = calling(), ids = on ? callBalls() : [], act = active(), turnDeg = top ? (innerWidth / innerHeight < 0.95 ? -90 : 0) : Math.round((side ? sYaw : ang) / PI * 2) * 90 - 90;
  const key = JSON.stringify([on, isAway(), ids, act, g.call, top, turnDeg, tray, wantPad, g.lock, Rules.onTable(g.w)]); if (key === callKey) return; callKey = key;
  $('call').style.display = on ? '' : 'none'; const need = !g.call.length || (g.mode === 'r' && g.lv[g.turn] === 2 && !g.lock && ids.some(i => !g.call.some(c => c.id === i))); $('mini').style.display = on && (need || wantPad) && !g.lock && !top && !isAway() && !byColor() ? '' : 'none'; $('mini').style.transform = `rotate(${turnDeg}deg)`;
  $('chips').innerHTML = ids.length ? ids.map(i => { const c = g.call.find(q => q.id === i); return `<button data-b="${i}" aria-pressed="${i === act}" ${isAway() ? 'disabled' : ''}>${icons([i])} ${Rules.rogue(g, Rules.onTable(g.w), i) ? (g.mode === 'r' ? 'rock' : 'rogue') + (byColor() ? '' : ', ') : byColor() ? Rules.COLORS[Rules.color(i)] : ''}${byColor() ? (c || g.call.some(q => Rules.color(q.id) === Rules.color(i)) ? ', called' : '') : c ? POCKET[c.p] : 'no pocket'}</button>`; }).join('') : isAway() ? '' : '<span>Tap a ball to call it</span>';
  if (on && !isAway() && !g.lock && !(g.mode === 'r' && g.chain)) $('chips').insertAdjacentHTML('beforeend', `<button data-pick="1" aria-expanded="${tray}">${tray ? 'Close' : 'Pick a ball'}</button>` + (tray ? `<div id="tray">${Rules.targets({ ...g, call: [] }).sort((a, b) => Rules.color(a) - Rules.color(b) || a - b).map(i => `<button data-b="${i}" aria-label="Call the ${i}" aria-pressed="${i === act}">${icons([i])}</button>`).join('')}</div>` : ''));
  document.querySelectorAll('#mini button').forEach(b => { const c = g.call.filter(q => q.p === +b.dataset.p); b.style.background = c.length ? hue(c[0].id) : ''; b.classList.toggle('set', !!c.length); });
  rings.forEach((m, i) => { const c = g.call.find(q => q.p === i); m.visible = on && !byColor(); m.material.color.set(c ? hue(c.id) === '#131313' ? '#fff' : hue(c.id) : '#ffffff').convertSRGBToLinear(); m.material.opacity = c ? 1 : 0.3; m.scale.setScalar(c ? 1.12 : 1); });
}
function comboUI() {
  const away = isAway(), list = comboIds(), c = g.call[0], key = JSON.stringify(['8', away, list, c, tray]); if (key === callKey) return; callKey = key; rings.forEach(m => m.visible = false);
  $('mini').style.display = 'none'; $('call').style.display = c || (!away && list.length) ? '' : 'none';
  $('chips').innerHTML = (c ? `<button data-b="${c.id}" aria-pressed="true" aria-label="Combo on the ${c.id}, called" ${away ? 'disabled' : ''}>${icons([c.id])} combo, called</button>` : '') + (away ? '' : `<button data-pick="1" aria-expanded="${tray}">${tray ? 'Close' : c ? 'Change' : 'Call a combo'}</button>` + (tray ? `<div id="tray">${list.map(i => `<button data-b="${i}" aria-label="Call a combo on the ${i}" aria-pressed="${!!c && c.id === i}">${icons([i])}</button>`).join('')}</div>` : ''));
}
function selectCombo(id) { // tap the called ball again to take the call back
  if (isAway() || !comboIds().includes(id)) return; const off = g.call.some(c => c.id === id); g.call = off ? [] : [{ id, p: -1 }]; tray = false; callKey = ''; callUI();
  say(off ? 'Combo call taken back' : `Calling a combo on the ${id}. Hit ${g.groups[g.turn] ? 'a ball of yours' : 'another ball'} first`);
}
function callPocket(p) {
  if (!calling() || isAway() || byColor()) return; if (g.lock) return say('Your call stands: the ' + g.call.map(c => c.id + ' in the ' + POCKET[c.p]).join(' and '), true); const id = active(); if (!id) return say('Tap the ball you want first, then its pocket', true);
  const old = g.call.find(c => c.id === id); g.call = g.mode === 'r' && g.lv[g.turn] === 1 ? [] : g.call.filter(c => c.id !== id); if (!old || old.p !== p) g.call.push({ id, p }); wantPad = false;
  const other = callBalls().find(i => !g.call.some(c => c.id === i)), pro = g.mode === 'r' && g.lv[g.turn] === 2; if (pro && other) sel = other; dirty = true; callKey = ''; callUI();
  say(!g.call.length ? 'Call your shot: tap a pocket' : pro && other ? `Now tap a pocket for the ${other}` : 'Called. Pull the cue to shoot' + (g.mode === 'c' && g.call.length === 1 && other ? `, or tap the ${other} to call it too` : ''));
}
function begin(n) { g = n; phase = g.over ? 'over' : 'aim'; cpu = swing = null; falling.clear(); msgFoul = false; orbit = 0; slow = acc = seen = 0; $('msg').style.visibility = ''; setTop(false); topMemo = null; resetShot(); ang = 0; hud(); prompt(); }
// ---- practice: no turns, no fouls, move anything, take shots back
let moving = false, past = [];
function practice() {
  const n = Rules.fresh('p', 'cpu', 'medium', setup()); n.w = Rules.fresh(pick.prac === '8' ? '8' : 'r', 'cpu', 'medium', { ...setup(), tb: n.tb }).w; n.kitchen = false;
  if (pick.prac === 's') { n.broken = true; for (const b of n.w.balls) if (b.id) for (let i = 0; i < 500; i++) { const x = (Math.random() * 2 - 1) * (C.HL - 0.12), y = (Math.random() * 2 - 1) * (C.HW - 0.12); if (n.w.balls.every(q => q === b || Math.hypot(q.x - x, q.y - y) > 0.14)) { b.x = x; b.y = y; break; } } }
  past = []; moving = false; return n;
}
function takeBack() {
  const p = past.pop(); if (!p) return; for (const q of p.b) Object.assign(g.w.balls.find(b => b.id === q.id), q, { vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, m: false });
  Object.assign(g, p.g); falling.clear(); msgFoul = false; resetShot(); ang = p.ang; hud(); say('Shot taken back');
}
function practiceUI() {
  const on = phase === 'aim', key = JSON.stringify(['p', on, moving, past.length]); if (key === callKey) return; callKey = key;
  rings.forEach(m => m.visible = false); $('mini').style.display = 'none'; $('call').style.display = on ? '' : 'none';
  $('chips').innerHTML = `<button data-prac="move" aria-pressed="${moving}">${moving ? 'Done moving' : 'Move balls'}</button><button data-prac="back" ${past.length ? '' : 'disabled'}>Undo shot</button><button data-prac="rack">Rack again</button>`;
}
function newGame() { if (net || ol) leave(); if (pick.mode === 'p') return begin(practice()); begin(Rules.startLag(Rules.fresh(pick.mode, pick.opp === '2p' ? '2p' : 'cpu', pick.opp, setup()))); }
function resetShot() { setPower(0); tip = { a: 0, b: 0 }; tilt = 0; sel = 0; shotMs = 0; tray = wantPad = false; if (side && !held) reframe = true; callKey = ''; $('tilt').value = 0; showSpin(); dirty = true; }
function aimAtBest() { // start each turn facing the nearest legal ball
  const c = cueBall(), ids = Rules.targets(g); let best = null; for (const b of g.w.balls) if (b.on && ids.includes(b.id)) { const d = Math.hypot(b.x - c.x, b.y - c.y); if (!best || d < best.d) best = { d, b }; }
  if (best) ang = Math.atan2(best.b.y - c.y, best.b.x - c.x); dirty = true;
}
function shoot(v, a, b, el) {
  applyTable();
  if (g.mode === 'p') { past.push({ ang, b: g.w.balls.map(b => ({ id: b.id, x: b.x, y: b.y, on: b.on, pocket: b.pocket })), g: { shots: g.shots, potted: g.potted, broken: g.broken, inHand: g.inHand } }); if (past.length > 100) past.shift(); moving = false; }
  before = Rules.onTable(g.w); g.w.ev.length = 0; seen = 0; acc = 0; g.w.t = 0; strike(cueBall(), ang, v, a, b, el); lastV = v; phase = 'roll'; orbit = 0; tick(0.25 + v / 9, 'cue'); say('');  $('msg').style.visibility = 'hidden'; slow = 0;
}
function finish() {
  for (const b of g.w.balls) { b.vx = b.vy = b.wx = b.wy = b.wz = 0; b.m = false; }
  if (isRemote()) { g.w.ev.length = 0; seen = 0; phase = 'wait'; pump(); return; } // the shooter's device has the result
  const by = g.turn, r = Rules.settle(g, g.w.ev.slice(), before); g.w.ev.length = 0; seen = 0; phase = g.over ? 'over' : 'aim'; msgFoul = !!r.foul; $('msg').style.visibility = '';
  if (g.mode === 'p' && !Rules.onTable(g.w).length) { const n = g.potted, s = g.shots; newGame(); say(`Table cleared: ${n} balls in ${s} shots. Racked again`); return; }
  resetShot(); after(r, by); if (net) { net.k++; sync({ by, foul: r.foul, group: r.group, points: r.points || 0, rogue: !!r.rogue, pots: r.pots, made: r.made || null, lose: !!r.lose, rerack: !!r.rerack, uncalled: r.uncalled || [], lag: r.lag || null }); }
}
function after(r, by) { // say what the shot meant
  const who = g.mode !== 'p' && (g.opp === 'cpu' ? by === 1 : net ? by !== net.seat : false); hud();
  if (r.lag) { ang = 0; const L = r.lag, n = name(by), you = n === 'You', w = L.won < 0 ? '' : name(L.won) === 'You' ? 'You win the lag' : name(L.won) + ' wins the lag'; return prompt((L.why ? `${you ? 'Your' : n + '’s'} lag doesn’t count, ${L.why}` : `${n} stopped ${inches(L.d)} from the rail`) + (L.again ? '. No winner, lag again' : w ? '. ' + w : '')); }
  if (g.over) {
    const w = g.opp === 'cpu' ? (g.winner ? 'The computer wins' : 'You win') : (name(g.winner) === 'You' ? 'You win' : name(g.winner) + ' wins'), why = r.lose ? (g.mode === '8' ? ' because the 8 went down early or on a foul' : '') : g.mode === '9' ? ' with the 9' : ' with the 8';
    if (g.mode === 'c') { const hi = Math.max(...g.score), lo = Math.min(...g.score); return say(g.winner < 0 ? `It's a tie, ${hi} points each. Press New game to play again` : `${w} ${hi} to ${lo}${hi === lo ? ', by sinking more balls' : ''}. Press New game to play again`); }
    if (g.mode === 'r') return say(`${w}, reaching ${g.tgt[g.winner]}. Final score ${g.score[0]} to ${g.score[1]}. Press New game to play again`);
    say(w + why + '. Press New game to play again'); return; }
  if (g.broken) aimAtBest(); else ang = 0;
  let pre = g.mode === 'p' ? r.foul : r.foul ? 'Foul: ' + r.foul : r.group ? (g.groups[0] === 'solid' ? name(0) : name(1)) + (name(g.groups[0] === 'solid' ? 0 : 1) === 'You' ? ' have' : ' has') + ' solids' : r.points ? `${who ? (net ? net.opp : 'Computer') + ' scores' : 'Good shot'}: ${r.points} point${r.points > 1 ? 's' : ''}` : r.rogue ? (g.mode === 'r' ? 'Rock down, no points' : 'Rogue ball, no points') : called() && r.pots.length && r.made && !r.made.length && g.shots > 1 ? 'That was not the called shot' : '';
  if (g.mode === '8' && !r.foul && r.uncalled && r.uncalled.length) pre = (pre ? pre + '. ' : '') + 'Uncalled combo, the ' + r.uncalled.join(' and ') + ' didn\'t count';
  if (r.rerack) pre = (pre ? pre + '. ' : '') + 'New rack, ' + (name(g.turn) === 'You' ? 'you break' : name(g.turn) + ' breaks');
  prompt(pre);
}
// ---------------------------------------------------------------- online: two devices, through the page's live room
/* Each player's presence carries one object, ol. k counts settled shots; the higher k is the true table (s).
   The shooter also sends the shot itself, so the other device can play it out before taking the shooter's result. */
let room = null, roomState = '', net = null, ol = null, oNote = '', oKey = '', aimT = 0, lastAim = '';
const isRemote = () => !!net && g.turn !== net.seat, isAway = () => isCpu() || isRemote();
const HOME = window.WebRoom ? location.origin + location.pathname.replace(/index\.html$/, '') : 'https://claude.ai/artifact/2aYXv53oR6SWzkbXSjqeed', inviteId = () => (/^#join-([a-z0-9]{4,12})$/.exec(location.hash) || [])[1]; let invite = inviteId();
const GAMES = { c: 'Colors', r: 'Rocks', 8: '8-ball', 9: '9-ball' }, SAVE = 'colorball-online', num = (v, d) => Number.isFinite(v) ? v : d, uid = () => Math.random().toString(36).slice(2, 10);
const nick = s => String(s || '').replace(/[^\p{L}\p{N} .'’_-]/gu, '').trim().slice(0, 14) || 'Friend';
const myNick = () => nick($('nick').value);
const others = () => room ? room.peers().filter(p => p.kind !== 'agent' && !p.sameTab && p.presence && p.presence.ol && p.presence.ol.v === 1) : [];
const pub = () => { if (room) room.presence({ ol: ol ? JSON.parse(JSON.stringify(ol)) : null }).catch(() => {}); };
const saved = () => { try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.gid && Date.now() - s.t < 864e5 && unpack(s.s) ? s : null; } catch (e) { return null; } };
const keep = () => { try { if (net && !g.over) localStorage.setItem(SAVE, JSON.stringify({ gid: net.gid, seat: net.seat, opp: net.opp, k: net.k, s: pack(g), t: Date.now() })); else localStorage.removeItem(SAVE); } catch (e) {} };
const round = v => Math.round(v * 1e6) / 1e6;
function pack(g) { return { la: g.lag || null, lg: g.log.slice(-200).map(e => [e.p, e.n, e.s, e.m, e.b, e.f]), ms: Math.round(g.ms), tb: g.tb, m: g.mode, t: g.turn, gr: g.groups, br: g.broken, ih: g.inHand, kt: g.kitchen, ov: g.over, wn: num(g.winner, -1), sh: g.shots, po: g.potted, co: g.color, sc: g.score, su: g.sunk, cl: g.call, ch: g.chain, lf: g.left, fs: g.first || 0, lv: g.lv, tg: g.tgt, pd: g.pend, rk: g.rk, lk: !!g.lock, b: g.w.balls.map(b => [b.id, round(b.x), round(b.y), b.on ? 1 : 0, b.pocket]) }; }
function unpack(s) { // comes from another device: take nothing on trust
  if (!s || !GAMES[s.m] || !Array.isArray(s.b)) return null;
  const n = Rules.fresh(s.m, 'net', '', { tb: s.tb }), two = (a, d) => [0, 1].map(i => num(a && a[i], d)), seat = v => v === 1 ? 1 : 0, lim = (v, m) => Math.max(-m, Math.min(m, v));
  for (const b of n.w.balls) { const q = s.b.find(q => Array.isArray(q) && q[0] === b.id); if (!q || !Number.isFinite(q[1]) || !Number.isFinite(q[2])) return null; b.x = lim(q[1], C.HL + 0.1); b.y = lim(q[2], C.HW + 0.1); b.on = !!q[3]; b.pocket = num(q[4], -1); const was = g.w.balls.find(o => o.id === b.id); if (was) b.q = was.q; }
  const ids = n.w.balls.map(b => b.id);
  const cnt = v => Math.max(0, Math.min(999, Math.round(num(v, 0))));
  const pt = a => Array.isArray(a) && Number.isFinite(a[0]) && Number.isFinite(a[1]) ? [lim(a[0], C.HL), lim(a[1], C.HW)] : null;
  return Object.assign(n, { lag: s.la && Array.isArray(s.la.d) && Array.isArray(s.la.at) ? { d: [0, 1].map(i => num(s.la.d[i], null)), at: [0, 1].map(i => pt(s.la.at[i])) } : null, log: (Array.isArray(s.lg) ? s.lg : []).slice(-200).filter(Array.isArray).map(e => ({ p: seat(e[0]), n: cnt(e[1]), s: cnt(e[2]), m: cnt(e[3]), b: cnt(e[4]), f: cnt(e[5]) })), ms: Math.max(0, num(s.ms, 0)), tb: Pool.tableOf(s.tb), turn: seat(s.t), groups: [0, 1].map(i => ['solid', 'stripe'].includes(s.gr && s.gr[i]) ? s.gr[i] : null), broken: !!s.br, inHand: !!s.ih, kitchen: !!s.kt, over: !!s.ov, winner: num(s.wn, -1), shots: num(s.sh, 0), potted: num(s.po, 0), color: two(s.co, 0), score: two(s.sc, 0), sunk: two(s.su, 0), call: (Array.isArray(s.cl) ? s.cl : []).filter(c => c && ids.includes(c.id) && (pockets[c.p] || c.p === -1)).slice(0, 2).map(c => ({ id: c.id, p: c.p })), chain: num(s.ch, 0), left: num(s.lf, 2), first: seat(s.fs), lv: two(s.lv, 1).map(v => v === 0 || v === 2 ? v : 1), tgt: two(s.tg, 6), pend: (Array.isArray(s.pd) ? s.pd : []).filter(v => v > 0 && v < 8).slice(0, 7), rk: num(s.rk, 1), lock: !!s.lk });
}
function outcome(r) { const list = v => (Array.isArray(v) ? v : []).filter(Number.isFinite).slice(0, 16); return r && typeof r === 'object' ? { by: r.by === 1 ? 1 : 0, foul: String(r.foul || '').slice(0, 80), group: ['solid', 'stripe'].includes(r.group) ? r.group : null, points: num(r.points, 0), rogue: !!r.rogue, pots: list(r.pots), made: r.made ? list(r.made) : undefined, lose: !!r.lose, rerack: !!r.rerack, uncalled: list(r.uncalled), lag: r.lag && typeof r.lag === 'object' ? { d: num(r.lag.d, 0), why: String(r.lag.why || '').slice(0, 60), won: r.lag.won === 0 || r.lag.won === 1 ? r.lag.won : -1, again: !!r.lag.again } : null } : null; }
function connect() {
  if (room || roomState === 'wait') return; roomState = 'wait';
  const no = () => { roomState = 'no'; room = null; online(); if (net) say('The online connection was lost. Reload the page to get back in'); };
  const get = window.WebRoom ? window.WebRoom(() => ol ? ol.gid : invite) : window.claude && window.claude.use ? window.claude.use('room') : null; if (!get) return no();
  get.then(r => { if (!r) return no(); room = r; roomState = 'ok'; r.onPeers(pump, no); if (ol) pub(); online(); }).catch(no);
}
function sync(r) { if (!net) return; ol.k = net.k; ol.s = pack(g); ol.r = r ? { ...r, by: r.by } : null; ol.shot = null; net.aim = null; pub(); keep(); }
const waitKey = 'colorball-wait', dropWait = () => { try { localStorage.removeItem(waitKey); } catch (e) {} };
const waiting = () => { try { const w = JSON.parse(localStorage.getItem(waitKey)); return w && Date.now() - w.t < 36e5 && /^[a-z0-9]{4,12}$/.test(w.gid) && ['r', '8'].includes(w.pick.mode) ? w : null; } catch (e) { return null; } };
const gameId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(v => (v % 36).toString(36)).join('');
function leave() { dropWait(); net = null; ol = null; pub(); try { localStorage.removeItem(SAVE); } catch (e) {} }
function enter(o) { dropWait(); net = { opp: 'Friend', seen: '', aim: null, goneAt: 0, gone: false, peer: '', at: Date.now(), ...o }; ol = { v: 1, st: 'play', gid: net.gid, seat: net.seat, n: myNick(), k: net.k }; }
function pump() {
  online(); if (!room) return;
  if (invite && !net && !(ol && ol.st === 'wait')) { const p = others().find(p => p.presence.ol.st === 'wait' && p.presence.ol.gid === invite); if (p) { const id = invite; invite = ''; return join({ id, peer: p.peer }); } }
  if (ol && ol.st === 'wait') {
    const p = others().find(p => { const o = p.presence.ol; return o.st === 'play' && o.gid === ol.gid && o.seat === 1; }); if (!p) return;
    const mode = ol.mode; enter({ gid: ol.gid, seat: 0, k: 0, opp: nick(p.presence.ol.n), peer: p.peer }); ol.opp = p.peer; begin(Rules.startLag(Rules.fresh(mode, 'net', '', setup()))); sync(); menu(false); prompt(net.opp + ' joined'); return;
  }
  if (!net) return;
  const c = others().filter(p => { const o = p.presence.ol; return o.st === 'play' && o.gid === net.gid && o.seat === 1 - net.seat; }), p = c.find(p => p.peer === net.peer) || c[0];
  if (!p) { if (!net.goneAt) net.goneAt = Date.now(); return; }
  const o = p.presence.ol; net.peer = p.peer; net.goneAt = 0; if (net.opp !== nick(o.n)) { net.opp = nick(o.n); hud(); }
  if (net.gone) { net.gone = false; hud(); prompt(net.opp + ' is back'); }
  if (net.k < 0) { const me = room.peers().find(p => p.sameTab); if (me && o.opp !== me.peer) { if (o.opp) { leave(); oNote = 'Someone else joined that game first.'; online(); } return; } }
  const busy = phase === 'roll' || phase === 'swing';
  if (num(o.k, -1) > net.k) {
    if (busy && o.k === net.k + 1) return; const n = unpack(o.s); if (!n) return; const joined = net.k < 0;
    g = n; net.k = o.k; net.aim = null; cpu = swing = null; falling.clear(); slow = acc = seen = 0; phase = g.over ? 'over' : 'aim'; $('msg').style.visibility = ''; resetShot(); if (!g.broken) ang = 0;
    ol.k = net.k; ol.s = pack(g); ol.r = null; ol.shot = null; pub(); keep(); if (joined) menu(false);
    const r = outcome(o.r); msgFoul = !!(r && r.foul); if (r) after(r, r.by); else { hud(); if (g.over) return; if (g.broken) aimAtBest(); prompt(joined ? 'You joined ' + net.opp + '. Table: ' + tableName(g.tb) : ''); }
  } else if (o.k === net.k && o.shot && typeof o.shot === 'object' && o.shot.id !== net.seen && isRemote() && !busy && !g.over) {
    const s = o.shot, n = unpack(s.s); net.seen = s.id; if (!n || ![s.ang, s.v, s.a, s.b, s.el].every(Number.isFinite)) return;
    n.turn = g.turn; g = n; ang = s.ang; phase = 'swing'; net.aim = null; hud(); callKey = ''; callUI(); if (g.call.length) say(net.opp + ' calls ' + callText());
    const v = Math.max(0.1, Math.min(maxV, s.v)), tipLen = Math.max(1, Math.hypot(s.a, s.b) / 0.51); swing = { t: g.call.length ? -1.6 : -0.6, from: Math.pow(Math.max(0, (v - 0.15) / (maxV - 0.15)), 1 / 1.8), v, a: s.a / tipLen, b: s.b / tipLen, el: Math.max(0, Math.min(1.1, s.el)) };
  } else if (o.k === net.k && o.aim && o.aim.k === net.k) net.aim = o.aim;
}
function sendShot() { if (!net) return; for (const b of g.w.balls) { b.x = round(b.x); b.y = round(b.y); } ol.shot = { id: uid(), k: net.k, s: pack(g), ang, v: swing.v, a: swing.a, b: swing.b, el: swing.el }; pub(); }
function netFrame(dt) {
  if (net.goneAt && !net.gone && Date.now() - net.goneAt > (net.k < 0 ? 12000 : 5000)) { if (net.k < 0) { leave(); oNote = 'That game is no longer open.'; online(); return; } net.gone = true; hud(); say(net.opp + ' left or lost connection. The game carries on if they come back'); }
  if (phase !== 'aim' || g.over) return;
  if (isRemote()) { const a = net.aim; if (!a) return; if (Number.isFinite(a.a)) ang += wrap(a.a - ang) * (1 - Math.exp(-dt * 9)); const c = cueBall();
    if (g.inHand && Number.isFinite(a.x) && Number.isFinite(a.y) && Rules.free(g.w, a.x, a.y, 0)) { c.x = a.x; c.y = a.y; } const p = Math.max(0, Math.min(1, num(a.p, 0))); if (Math.abs(p - power) > 0.005) setPower(p);
  } else if ((aimT += dt) > 0.12) { aimT = 0; const c = cueBall(), a = { k: net.k, a: round(ang), x: round(c.x), y: round(c.y), p: Math.round(power * 100) / 100 }, key = JSON.stringify(a); if (key !== lastAim) { lastAim = key; ol.aim = a; pub(); } }
}
function online() { // the Online part of the menu
  if (!$('menu').classList.contains('show')) return; const on = pick.opp === 'net' && pick.mode !== 'p', was = saved();
  $('online').style.display = on ? '' : 'none'; $('bgo').style.display = on ? 'none' : ''; if (!on) { oKey = ''; return; }
  const wait = roomState === 'ok' && !net && !(ol && ol.st === 'wait') ? others().filter(p => p.presence.ol.st === 'wait').map(p => ({ id: p.presence.ol.gid, peer: p.peer, t: `Join ${nick(p.presence.ol.n)}: ${GAMES[p.presence.ol.mode] || 'Colors'}` })) : [];
  const state = roomState === 'no' ? 'no' : roomState !== 'ok' ? 'wait' : net ? (net.k < 0 ? 'joining' : g.over ? 'over' : 'play') : ol ? 'host' : 'lobby';
  const key = JSON.stringify([state, wait, oNote, net && net.opp, pick.mode, !!was]); if (key === oKey) return; oKey = key;
  const btn = (t, fn, big) => { const b = document.createElement('button'); b.textContent = t; b.className = big ? 'go' : ''; b.onclick = fn; return b; }, acts = [];
  let t = { no: 'Online play isn’t available here. ' + (window.WebRoom ? 'Check your internet connection, then reload the page.' : 'You need to be signed in to Claude, and the owner of this game needs to invite you by email from its Share menu.'), wait: 'Connecting…', joining: 'Joining the game…', over: net && `Game over. Play ${net.opp} again?`, play: net && `You’re playing ${net.opp}.`, host: 'Waiting for someone to join. Send your friend the invite link, and keep this page open.', lobby: invite ? 'Looking for the game you were invited to. Ask your friend to keep it open.' : wait.length ? 'Pick a game to join, or start your own.' : 'Start a game, then send your friend the invite link.' }[state];
  if (state === 'lobby') { wait.forEach(w => acts.push(btn(w.t, () => join(w), true))); if (was) acts.push(btn('Get back into your game with ' + nick(was.opp), () => rejoin(was))); acts.push(btn('Start a game of ' + GAMES[pick.mode], host, !wait.length)); }
  if (state === 'host') { const link = HOME + '#join-' + ol.gid, b = btn('Copy invite link', () => navigator.clipboard.writeText(link).then(() => { b.textContent = 'Copied. Now text it to your friend'; }).catch(() => { b.textContent = 'Press and hold the link below to copy it'; }), true), l = document.createElement('input'); l.readOnly = true; l.value = link; l.className = 'lnk'; l.setAttribute('aria-label', 'Invite link'); l.onfocus = () => l.select(); acts.push(b, l); }
  if (state === 'host' || state === 'joining') acts.push(btn('Cancel', () => { leave(); online(); }));
  if (state === 'over') acts.push(btn('Rematch', rematch, true));
  if (state === 'over' || state === 'play') acts.push(btn('Leave this game', () => { leave(); begin(Rules.fresh(pick.mode, 'cpu', 'medium', setup())); hud(); prompt(); online(); }));
  $('ost').textContent = (oNote ? oNote + ' ' : '') + t; $('oact').replaceChildren(...acts); oNote = '';
  oKey = JSON.stringify([state, wait, oNote, net && net.opp, pick.mode, !!was]);
}
function host() { audio(); invite = ''; ol = { v: 1, st: 'wait', gid: gameId(), n: myNick(), mode: pick.mode }; if (window.WebRoom) try { localStorage.setItem(waitKey, JSON.stringify({ gid: ol.gid, pick, t: Date.now() })); } catch (e) {} pub(); online(); }
function join(w) { audio(); enter({ gid: w.id, seat: 1, k: -1, peer: w.peer, goneAt: Date.now() }); pub(); online(); pump(); }
function rejoin(s) { audio(); enter({ gid: s.gid, seat: s.seat === 1 ? 1 : 0, k: num(s.k, 0), opp: nick(s.opp) }); begin(unpack(s.s)); hud(); if (g.broken) aimAtBest(); prompt(); sync(); menu(false); pump(); }
function rematch() { const n = Rules.fresh(g.mode, 'net', '', { tb: g.tb }); n.lv = g.lv; n.tgt = g.tgt; begin(Rules.startLag(n)); net.k++; sync(); menu(false); }
try { $('nick').value = localStorage.getItem('colorball-nick') || ''; } catch (e) {}
$('nick').addEventListener('input', () => { try { localStorage.setItem('colorball-nick', $('nick').value); } catch (e) {} if (ol) { ol.n = myNick(); pub(); } });
// ---------------------------------------------------------------- guide: the same physics, run ahead
function updateGuide() {
  dirty = false; const show = phase === 'aim' && !isAway() && !g.over; aimed = 0; lnCue.visible = lnAfter.visible = lnObj.visible = ghost.visible = false; if (!show) return;
  const lean = [C.leanX, C.leanY, C.dipZ]; C.leanX = C.leanY = C.dipZ = 0; // reading the lean is the player's job
  const w = clone(g.w), c = w.balls[0]; strike(c, ang, power > 0.02 ? speedOf(power) : 3, tip.a, tip.b, tilt);
  const p0 = [[c.x, c.y]], p1 = [], p2 = []; let hit = null, rails = 0, seenEv = 0, o = null, t1 = 0, l1 = 0, l2 = 0, px, py, qx, qy;
  for (let i = 0; i < 9000; i++) {
    if (!step(w, C.dt)) break;
    for (; seenEv < w.ev.length; seenEv++) { const e = w.ev[seenEv]; if (!hit && e.k === 'ball' && e.a === 0) { hit = e; o = w.balls.find(b => b.id === e.b); p0.push([e.x, e.y]); p1.push([e.x, e.y]); p2.push([o.x, o.y]); px = e.x; py = e.y; qx = o.x; qy = o.y; t1 = w.t; } else if (!hit && e.k === 'rail' && e.a === 0) { rails++; p0.push([c.x, c.y]); } }
    if (!c.on && !hit) break;
    if (!hit) { if (i % 24 === 0) p0.push([c.x, c.y]); if (rails > 1) break; }
    else { if (guide < 2) break; if (i % 15 === 0) { if (c.on && l1 < 0.35) { l1 += Math.hypot(c.x - px, c.y - py); px = c.x; py = c.y; p1.push([px, py]); } if (o.on && l2 < 0.55) { l2 += Math.hypot(o.x - qx, o.y - qy); qx = o.x; qy = o.y; p2.push([qx, qy]); } } if (w.t - t1 > 1.2 || (l1 >= 0.35 && l2 >= 0.55)) break; }
  }
  [C.leanX, C.leanY, C.dipZ] = lean; aimed = hit ? hit.b : 0; callUI(); if (!guide) return;
  setRibbon(lnCue, p0); setRibbon(lnAfter, p1); setRibbon(lnObj, p2);
  const good = !hit || g.mode === 'r' || Rules.targets(g).includes(hit.b), col = good ? 0xffffff : 0xff6a50; for (const m of [lnCue, lnObj, ghost]) m.material.color.setHex(col);
  if (hit) { ghost.visible = true; ghost.position.set(hit.x, 0.003, -hit.y); }
}
// ---------------------------------------------------------------- camera
const want = { p: new T.Vector3(), q: new T.Quaternion() }, M = new T.Matrix4(), V = (x, y, z) => new T.Vector3(x, y, z); let first = true;
function camera(dt) {
  const W = innerWidth, H = innerHeight, port = W / H < 0.95, up = V(0, 1, 0), tgt = V(0, 0, 0), tf = Math.tan(cam.fov * PI / 360);
  if (top) {
    const fw = Math.max(0.45, (W - (port ? 130 : 190)) / W), fh = Math.max(0.45, (H - (port ? 350 : 250)) / H), ex = (port ? HW : HL) + 0.16, ey = (port ? HL : HW) + 0.16, h = Math.max(ey / (tf * fh), ex / (tf * cam.aspect * fw)); camD = h / zm; want.p.set(pan.x, camD, -pan.y); tgt.set(pan.x, 0, -pan.y); if (port) up.set(1, 0, 0); else up.set(0, 0, -1);
  } else if (side) {
    const far = (port ? 1.75 : 1.9) / (tf * Math.min(cam.aspect, 1.3)), roll = phase !== 'aim' && phase !== 'swing' && !held, c = cueBall();
    if (reframe && !dirty) { // stand beside the shot: cue ball and target both in the picture
      reframe = false; const gx = ghost.visible ? ghost.position.x : c.x + Math.cos(ang) * 0.8, gy = ghost.visible ? -ghost.position.z : c.y + Math.sin(ang) * 0.8;
      pan.x = (c.x + gx) / 2; pan.y = (c.y + gy) / 2; sYaw = ang + PI / 2; if (Math.cos(sYaw) * pan.x + Math.sin(sYaw) * pan.y > 0) sYaw -= PI; sPitch = port ? 0.75 : 0.5; zm = 1;
      sDist = Math.min(far, Math.max(1.3, (Math.hypot(gx - c.x, gy - c.y) / 2 + 0.35) / (tf * Math.min(cam.aspect, 1.3) * (port ? 0.62 : 0.8))));
    }
    camD = roll ? Math.max(sDist / zm, port ? far * 0.6 : far) : Math.min(far * 1.15, sDist / zm); const pt = sPitch, mpp = port ? 2 * camD * tf / H : 0, sr = 55 * mpp, sf = -55 * mpp / Math.sin(pt), px = (roll ? 0 : pan.x) + Math.sin(sYaw) * sr + Math.cos(sYaw) * sf, py = (roll ? 0 : pan.y) - Math.cos(sYaw) * sr + Math.sin(sYaw) * sf; // on an upright phone, keep the shot clear of the buttons
    tgt.set(px, 0.02, -py);
    want.p.set(px - Math.cos(sYaw) * Math.cos(pt) * camD, Math.sin(pt) * camD + 0.06, -(py - Math.sin(sYaw) * Math.cos(pt) * camD));
  } else {
    const c = cueBall(), roll = phase !== 'aim', yaw = ang + orbit, pt = roll ? Math.max(pitch, 0.5) : pitch, d = roll && !held ? Math.max(dist, port ? 3 : 2.3) : dist, cx = c.on ? c.x : 0, cy = c.on ? c.y : 0, f = roll ? 0.35 : 1;
    tgt.set(cx * f + (roll ? 0 : Math.cos(yaw) * 0.3), 0.02, -(cy * f + (roll ? 0 : Math.sin(yaw) * 0.3)));
    want.p.set(tgt.x - Math.cos(yaw) * Math.cos(pt) * d, Math.sin(pt) * d + 0.06, tgt.z + Math.sin(yaw) * Math.cos(pt) * d);
  }
  brand.rotation.z = top && !port ? 0 : -PI / 2;
  M.lookAt(want.p, tgt, up); want.q.setFromRotationMatrix(M);
  const k = first ? 1 : 1 - Math.exp(-dt * (drag || ptrs.size ? 16 : phase === 'roll' ? 3 : 6)); cam.position.lerp(want.p, k); cam.quaternion.slerp(want.q, k); first = false;
}
let ratio = Math.min(devicePixelRatio || 1, 2);
function resize() { const W = innerWidth, H = innerHeight; gl.setPixelRatio(ratio); gl.setSize(W, H, false); cam.aspect = W / H; cam.fov = W / H < 0.95 ? 54 : 42; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
function setView(v) { top = v === 'top'; side = v === 'side'; zm = 1; pan = { x: 0, y: 0 }; orbit = 0; held = false; reframe = side; if (v === 'cue') { pitch = 0.4; dist = 1.35; } callKey = ''; dirty = true;
  document.querySelectorAll('#cams [data-cam]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cam === v)); }
function setTop(v) { setView(v ? 'top' : 'cue'); }
function setLook(v) { look = v; $('look').setAttribute('aria-pressed', v); view.style.cursor = v ? 'move' : ''; }
const keepPan = () => { const m = 1; pan.x = Math.max(-HL * m, Math.min(HL * m, pan.x)); pan.y = Math.max(-HW * m, Math.min(HW * m, pan.y)); };
function lookBy(dx, dy, slide) { // move the camera, never the cue
  held = true;
  if (top || (side && slide)) {
    const mpp = 2 * camD * Math.tan(cam.fov * PI / 360) / innerHeight, port = innerWidth / innerHeight < 0.95;
    if (top) { if (port) { pan.x += dy * mpp; pan.y += dx * mpp; } else { pan.x -= dx * mpp; pan.y += dy * mpp; } }
    else { const f = dy * mpp / Math.max(0.35, Math.sin(sPitch)), r = -dx * mpp; pan.x += Math.sin(sYaw) * r + Math.cos(sYaw) * f; pan.y += -Math.cos(sYaw) * r + Math.sin(sYaw) * f; }
    keepPan();
  } else if (side) { sYaw -= dx * 0.005; sPitch = clampP(sPitch + dy * 0.004); callKey = ''; dirty = true; }
  else { orbit -= dx * 0.005; pitch = clampP(pitch + dy * 0.004); }
}
// ---------------------------------------------------------------- input
const ray = new T.Raycaster(), plane = new T.Plane(V(0, 1, 0), -R), hitP = V(0, 0, 0), view = $('view'); let drag = null; const ptrs = new Map(); let pinch = 0, mid = null;
function ground(e) { ray.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }, cam); return ray.ray.intersectPlane(plane, hitP) ? { x: hitP.x, y: -hitP.z } : null; }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
view.addEventListener('pointerdown', e => {
  if (!(panel === 'cams' && look)) openPanel('');
  audio(); view.focus({ preventScroll: true }); try { view.setPointerCapture(e.pointerId); } catch (x) {} ptrs.set(e.pointerId, e);
  if (ptrs.size > 1) { drag = null; pinch = 0; mid = null; return; }
  const p = ground(e), c = cueBall(), looking = look || e.button === 2, place = !looking && canAim() && g.inHand && p && Math.hypot(p.x - c.x, p.y - c.y) < (top ? 0.12 : 0.09) ? c : moving && !looking && canAim() && p ? g.w.balls.filter(b => b.on).map(b => [Math.hypot(b.x - p.x, b.y - p.y), b]).filter(q => q[0] < 0.11).sort((a, b) => a[0] - b[0]).map(q => q[1])[0] : null;
  drag = { x: e.clientX, y: e.clientY, moved: 0, t0: e.timeStamp, t: e.timeStamp, v: 0, looking, place, a: p ? Math.atan2(p.y - c.y, p.x - c.x) : 0 };
});
view.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e);
  if (ptrs.size > 1) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); const m = { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }; if (pinch) { zoom(pinch / d, m); lookBy(m.clientX - mid.clientX, m.clientY - mid.clientY, true); } pinch = d; mid = m; return; }
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.place) { const p = ground(e); if (p) { const c = drag.place, lim = R + 0.001, x = Math.max(-HL + lim, Math.min(g.kitchen && !c.id ? -HL / 2 : HL - lim, p.x)), y = Math.max(-HW + lim, Math.min(HW - lim, p.y)); if (Rules.free(g.w, x, y, c.id)) { c.x = x; c.y = y; dirty = true; } } return; }
  if (drag.moved < 4) return;
  if (drag.looking) return lookBy(dx, dy, false);
  // slow drags turn the cue finely, quick swipes turn it fast; a mostly up-and-down drag only tilts the camera
  const px = Math.hypot(dx, dy), ms = Math.max(4, e.timeStamp - drag.t); drag.t = e.timeStamp; drag.v += (px / ms - drag.v) * 0.35;
  const q = Math.max(0, Math.min(1, (drag.v - 0.1) / 0.8)), gain = (0.36 + 0.64 * q * q * (3 - 2 * q)) * (e.shiftKey ? 0.3 : 1);
  if (!canAim()) return lookBy(dx, dy, false);
  if (top || side) { const p = ground(e), c = cueBall(); if (p) { const a = Math.atan2(p.y - c.y, p.x - c.x); ang += wrap(a - drag.a) * gain * (side ? 0.4 : 1) * Math.min(1, Math.hypot(p.x - c.x, p.y - c.y) / 0.5); drag.a = a; } }
  else { if (Math.abs(dy) < Math.abs(dx) * 2.5) ang -= dx * (e.shiftKey ? 0.0005 : 0.0016 + 0.0019 * Math.min(1, Math.max(0, (drag.v - 0.1) / 0.6))); pitch = clampP(pitch + dy * 0.004); }
  dirty = true;
});
const clampP = p => Math.max(0.1, Math.min(1.35, p)), zoom = (f, e) => {
  held = true; if (!top && !side) { dist = Math.max(0.4, Math.min(4.5, dist * f)); return; }
  const was = zm; zm = Math.max(top ? 1 : 0.4, Math.min(top ? 8 : 3, zm / f)); const p = e && zm > was ? ground(e) : null; if (p && Math.abs(p.x) < HL + 0.2 && Math.abs(p.y) < HW + 0.2) { const k = 1 - was / zm; pan.x += (p.x - pan.x) * k; pan.y += (p.y - pan.y) * k; } keepPan(); };
const up = e => { ptrs.delete(e.pointerId); pinch = 0; if (e.type === 'pointerup' && drag && !drag.looking && !drag.place && drag.moved < 4 && e.timeStamp - drag.t0 < 300 && canAim()) { const p = ground(e), c = cueBall(), pk = p && calling() ? pockets.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.11) : -1; const bl = calling() ? ballAt(e.clientX, e.clientY, pk >= 0 ? 14 : 26) : null; if (bl && bl.id !== sel) selectBall(bl.id); else if (pk >= 0) callPocket(pk); else if (p && Math.abs(p.x) < HL + 0.1 && Math.abs(p.y) < HW + 0.1 && Math.hypot(p.x - c.x, p.y - c.y) > 0.06) { ang = Math.atan2(p.y - c.y, p.x - c.x); dirty = true; } } drag = null; };
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
view.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.003), e); }, { passive: false });
view.addEventListener('contextmenu', e => e.preventDefault());
function setPower(p) { power = p; $('fill').style.clipPath = `inset(0 0 ${100 - p * 100}% 0)`; $('stick').style.top = p * 100 + '%'; $('mph').textContent = p > 0.02 ? (speedOf(p) * 2.237).toFixed(1) + ' mph' : 'Pull'; $('power').setAttribute('aria-valuenow', Math.round(p * 100)); dirty = true; }
function release() { if (power > 0.02 && canAim() && byColor() && calling() && !g.call.length) { const id = active(); if (id) g.call = [{ id, p: -1 }]; }
  const short = calling() && (!g.call.length || (g.mode === 'r' && g.lv[g.turn] === 2 && !g.lock && callBalls().some(i => !g.call.some(c => c.id === i))));
  if (power > 0.02 && canAim() && short) { setPower(0); say(byColor() ? 'Tap a ball of your color first' : g.call.length ? 'Pro calls both balls: tap a pocket for the other one' : 'Call your shot first: tap a pocket', true); }
  else if (power > 0.02 && canAim()) { swing = { t: 0, from: power, v: speedOf(power), a: tip.a, b: tip.b, el: tilt }; phase = 'swing'; sendShot(); updateGuide(); } else setPower(0); }
{ let y0 = null; const pw = $('power');
  pw.addEventListener('pointerdown', e => { audio(); if (!canAim()) return; pw.setPointerCapture(e.pointerId); y0 = e.clientY; setPower(0); });
  pw.addEventListener('pointermove', e => { if (y0 !== null) setPower(Math.max(0, Math.min(1, (e.clientY - y0) / (pw.clientHeight * 0.8)))); });
  pw.addEventListener('pointerup', () => { if (y0 !== null) { y0 = null; release(); } }); pw.addEventListener('pointercancel', () => { y0 = null; setPower(0); }); }
function showSpin() { $('bspin').firstChild.style.transform = `translate(${tip.a * 30}px,${-tip.b * 30}px)`; $('bspin').classList.toggle('set', !!(tip.a || tip.b || tilt)); $('dot').style.transform = `translate(${tip.a * 88}px,${-tip.b * 88}px)`; $('tiltv').textContent = Math.round(tilt * 180 / PI) + '°';
  const n = []; if (tip.b > 0.06) n.push('Follow'); if (tip.b < -0.06) n.push('Draw'); if (tip.a < -0.06) n.push('left'); if (tip.a > 0.06) n.push('right'); $('spinv').textContent = n.length ? n.join(' ').replace(/^./, s => s.toUpperCase()) : 'Centre ball'; }
{ const pad = $('pad'), set = e => { const b = pad.getBoundingClientRect(); let x = (e.clientX - b.left) / b.width * 2 - 1, y = 1 - (e.clientY - b.top) / b.height * 2; const l = Math.hypot(x, y); if (l > 0.5) { x *= 0.5 / l; y *= 0.5 / l; } tipTo(x, y); };
  pad.addEventListener('pointerdown', e => { if (!canAim()) return; pad.setPointerCapture(e.pointerId); set(e); }); pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId) && canAim()) set(e); }); pad.addEventListener('dblclick', () => tipTo(0, 0));
  pad.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (k && canAim()) { e.preventDefault(); e.stopPropagation(); let a = tip.a + k[0] * 0.05, b = tip.b + k[1] * 0.05; if (Math.hypot(a, b) <= 0.501) tipTo(a, b); } }); }
function tipTo(a, b) { const s = $('pad').clientWidth / 88; tip = { a, b }; showSpin(); $('dot').style.transform = `translate(${a * 44 * s}px,${-b * 44 * s}px)`; dirty = true; }
$('tilt').addEventListener('input', e => { if (canAim()) { tilt = e.target.value * PI / 180; dirty = true; } else e.target.value = tilt * 180 / PI; showSpin(); tipTo(tip.a, tip.b); });
{ let t = 0; const stop = () => { clearInterval(t); t = 0; }; // hold + or − to keep zooming
  document.querySelectorAll('#cams [data-zoom]').forEach(b => { const f = +b.dataset.zoom < 1 ? 1 / 1.022 : 1.022; b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} stop(); let n = 0; t = setInterval(() => { if (n++ < 400) zoom(f); else stop(); }, 16); for (let i = 0; i < 5; i++) zoom(f); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture', 'contextmenu']) b.addEventListener(k, stop); }); addEventListener('blur', stop); }
for (const k of ['spin', 'more', 'cams']) { $('b' + k).onclick = () => openPanel(panel === k ? '' : k); for (const ev of ['pointerdown', 'input', 'keydown']) $(k === 'more' ? 'btns' : k).addEventListener(ev, () => openPanel(k)); }
$('bstat').onclick = () => showStats($('stats').hidden); $('stx').onclick = () => { showStats(false); $('bstat').focus({ preventScroll: true }); };
$('cams').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.cam) { setView(b.dataset.cam); setLook(false); } else if (b.dataset.zoom) { if (!e.detail) zoom(+b.dataset.zoom); } else setLook(!look); }; $('bguide').onclick = () => { guide = (guide + 2) % 3; $('bguide').textContent = 'Guide: ' + ['off', 'short', 'full'][guide]; dirty = true; };
$('bsound').onclick = () => { sound = !sound; $('bsound').textContent = 'Sound: ' + (sound ? 'on' : 'off'); };
document.querySelectorAll('#mini button').forEach(b => b.onclick = () => callPocket(+b.dataset.p));
$('chips').onclick = e => { const b = e.target.closest('button'); if (!b || !canAim()) return; if (b.dataset.prac) { if (b.dataset.prac === 'move') { moving = !moving; callKey = ''; callUI(); say(moving ? 'Drag any ball to move it' : 'Line up any ball'); } else if (b.dataset.prac === 'back') takeBack(); else begin(practice()); return; } if (b.dataset.pick) { tray = !tray; callKey = ''; callUI(); } else if (comboing()) selectCombo(+b.dataset.b); else selectBall(+b.dataset.b); };
const menu = v => { $('menu').classList.toggle('show', v); if (v) { paint(); $('bgo').focus({ preventScroll: true }); $('menu').scrollTop = 0; } else view.focus({ preventScroll: true }); };
const paint = () => { $('about').textContent = ABOUT[pick.table] + ' ' + PLAYS[pick.felt]; $('erules').style.display = pick.mode === '8' ? '' : 'none'; $('crules').style.display = pick.mode === 'c' ? '' : 'none'; $('rrules').style.display = $('frock').style.display = pick.mode === 'r' ? '' : 'none'; $('olv').style.display = pick.mode === 'r' ? '' : 'none'; { const t = [0, 1].map(i => Rules.goal(+pick.race, +pick['lv' + i])); $('rgoal').textContent = `You need ${t[0]}, they need ${t[1]}.`; } document.querySelectorAll('.opt button').forEach(b => b.setAttribute('aria-pressed', pick[b.parentNode.dataset.k] === b.dataset.v)); $('fopp').style.display = pick.mode === 'p' ? 'none' : ''; $('fprac').style.display = pick.mode === 'p' ? '' : 'none'; if (pick.opp === 'net' && pick.mode !== 'p') connect(); online(); };
document.querySelectorAll('.opt button').forEach(b => b.onclick = () => { const k = b.parentNode.dataset.k; pick[k] = b.dataset.v; if (k === 'table') pick.felt = Pool.TABLES[pick.table].felt; if ((k === 'table' || k === 'felt') && !net && !g.broken && !g.shots && phase === 'aim') begin(g.mode === 'p' ? practice() : Rules.fresh(g.mode, g.opp, g.level, setup())); paint(); });
$('bnew').onclick = () => menu(true); $('bback').onclick = () => { menu(false); if (!net && !ol && g.mode !== 'p' && !g.lag && !g.broken && !g.shots && phase === 'aim') begin(Rules.startLag(g)); }; $('bgo').onclick = () => { audio(); menu(false); newGame(); };
addEventListener('hashchange', () => { invite = inviteId(); if (invite && !net) { pick.opp = 'net'; menu(true); pump(); } });
addEventListener('keydown', e => {
  if (e.key === 'Escape') return menu(false); if (e.target.matches('input,button') || !canAim()) return; const s = e.shiftKey ? 0.0004 : 0.002;
  if (e.key === 'ArrowLeft') ang += s; else if (e.key === 'ArrowRight') ang -= s; else if (e.key === 'ArrowUp') setPower(Math.min(1, power + 0.02)); else if (e.key === 'ArrowDown') setPower(Math.max(0, power - 0.02)); else if (e.key === ' ' && !e.repeat) release(); else if (e.key === 'v') setView(top ? 'cue' : side ? 'top' : 'side'); else return; e.preventDefault(); dirty = true;
});
// ---------------------------------------------------------------- sound
let ac = null, noise = null;
function audio() { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch (e) {} if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); }
function tick(vol, kind) {
  if (!ac || !sound || ac.state !== 'running') return; vol = Math.min(1, vol); const t = ac.currentTime, [f, q, len, mul] = { ball: [2900, 5, 0.045, 1.1], rail: [210, 1.2, 0.1, 0.9], pot: [130, 1, 0.26, 1.3], cue: [1100, 2, 0.05, 0.9] }[kind];
  const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain(); s.buffer = noise; bp.type = 'bandpass'; bp.frequency.value = f * (0.94 + Math.random() * 0.12); bp.Q.value = q; gn.gain.setValueAtTime(vol * mul, t); gn.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(bp).connect(gn).connect(ac.destination); s.start(t); s.stop(t + len);
}
// ---------------------------------------------------------------- frame loop
function runCpu(dt) {
  if (!cpu) cpu = { it: Rules.think(g), t: 0, s: null };
  cpu.t += dt;
  if (!cpu.s) { const end = performance.now() + 9; let r; do r = cpu.it.next(); while (!r.done && performance.now() < end); if (r.done) { cpu.s = r.value; if (cpu.s.place) Object.assign(cueBall(), cpu.s.place); if (calling()) { g.call = cpu.s.call || []; callUI(); say('Computer calls ' + callText()); } else if (comboing()) { g.call = cpu.s.call || []; callUI(); if (g.call.length) say('Computer calls ' + callText()); } cpu.t = 0; cpu.from = ang; } return; }
  const hold = calling() || (comboing() && g.call.length) ? 1.1 : 0, u = Math.min(1, cpu.t / 1.1), e = u * u * (3 - 2 * u); ang = cpu.from + wrap(cpu.s.ang - cpu.from) * e;
  if (cpu.t > 1.4 + hold) { const s = cpu.s; cpu = null; phase = 'swing'; swing = { t: -0.6, from: Math.pow(Math.max(0, (s.v - 0.15) / (maxV - 0.15)), 1 / 1.8), v: s.v, a: s.a, b: s.b, el: 0 }; }
}
let pull = 0;
function frame(dt) {
  applyTable(); tidy(); statsTime(dt);
  if (net) netFrame(dt);
  if (phase === 'aim' && isCpu() && !$('menu').classList.contains('show')) runCpu(dt);
  if (phase === 'aim') pull = power * 0.3;
  if (phase === 'swing') { swing.t += dt; if (swing.t < 0) pull = swing.from * 0.3 * Math.max(0, Math.min(1, (swing.t + 0.6) / 0.5)); else { const u = swing.t / 0.09; pull = swing.from * 0.3 * (1 - u); if (u >= 1) { const s = swing; swing = null; setPower(0); shoot(s.v, s.a, s.b, s.el); } } }
  if (phase === 'roll') {
    acc += dt; let alive = true; while (acc >= C.dt) { acc -= C.dt; alive = step(g.w, C.dt); if (!alive) break; }
    for (; seen < g.w.ev.length; seen++) { const e = g.w.ev[seen]; tick(e.k === 'pot' ? 0.4 + e.v / 8 : e.v / (e.k === 'rail' ? 5 : 3.5), e.k); if (e.k === 'pot') { const b = g.w.balls.find(q => q.id === e.a); falling.set(e.a, { x: b.x, y: b.y, vx: b.vx, vy: b.vy, z: R, vz: 0, t: 0, p: pockets[e.p] }); hud(); } }
    if ((!alive || Rules.still(g.w)) && !falling.size) { slow += dt; if (slow > 0.35) finish(); } else slow = 0;
  }
  for (const b of g.w.balls) if (b.on && b.m) spinBall(b, dt);
  const byId = new Map(g.w.balls.map(b => [b.id, b]));
  meshes.forEach((m, id) => {
    const b = byId.get(id), f = falling.get(id); m.visible = !!b && (b.on || !!f); m.shade.visible = !!b && b.on; if (!m.visible) return;
    if (f && !b.on) { f.t += dt; f.vz -= 9.81 * dt; f.z += f.vz * dt; f.x += f.vx * dt; f.y += f.vy * dt; const ox = f.x - f.p.x, oy = f.y - f.p.y, l = Math.hypot(ox, oy), lim = f.p.r - R; if (l > lim) { f.x = f.p.x + ox / l * lim; f.y = f.p.y + oy / l * lim; f.vx *= 0.3; f.vy *= 0.3; } m.position.set(f.x, f.z, -f.y); if (f.t > 0.3) falling.delete(id); }
    else { if (f) falling.delete(id); m.position.set(b.x, R, -b.y); m.shade.position.set(b.x, 0.001, -b.y); m.quaternion.set(b.q[1], b.q[3], -b.q[2], b.q[0]); }
  });
  cue.visible = (phase === 'aim' && !(isCpu() && !cpu?.s)) || phase === 'swing';
  if (cue.visible) { const c = cueBall(), t = swing || { a: tip.a, b: tip.b, el: tilt }, phi = Math.max(0.12, t.el), dx = Math.cos(ang), dy = Math.sin(ang), k = R * Math.sqrt(1 - t.a * t.a - t.b * t.b) + 0.008 + pull, cp = Math.cos(phi), sp = Math.sin(phi);
    cue.rotation.set(0, ang, -phi); cue.position.set(c.x + dy * t.a * R + sp * dx * t.b * R - cp * dx * k, R + cp * t.b * R + sp * k, -(c.y - dx * t.a * R + sp * dy * t.b * R - cp * dy * k)); }
  if (dirty) updateGuide(); else if (phase !== 'aim' && lnCue.visible) updateGuide();
  if (phase !== 'aim') callUI(); else if (isAway()) callUI();
  { const p = g.lag && g.lag.at[0]; lagRing.visible = !!p; if (p) lagRing.position.set(p[0], lagRing.position.y, -p[1]); }
  { const id = comboing() ? (g.call[0] || {}).id : calling() && !isAway() ? active() : 0, b = id && g.w.balls.find(q => q.id === id && q.on); callRing.visible = !!b; if (b) { callRing.position.x = b.x; callRing.position.z = -b.y; callRing.material.opacity = sel === id || g.call.some(c => c.id === id) ? 0.95 : 0.4; } }
  camera(dt); gl.render(scene, cam);
}
let last = 0, sum = 0, cnt = 0; const loop = t => { const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t; frame(dt);
  sum += dt; if (++cnt === 60) { if (sum > 1.45 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); resize(); } sum = cnt = 0; } // slower machine: draw fewer pixels
  requestAnimationFrame(loop); };
// keep a game in progress across a page update
const start = d => { const going = d && d.g && d.g.w && d.g.opp !== 'net'; if (going) { g = { log: [], ms: 0, ...d.g }; pick = { ...pick, ...d.pick }; if (!['r', '8', 'p'].includes(pick.mode)) pick.mode = 'r'; ang = d.ang || 0; } hud(); prompt(); dirty = true; if (!going) { const w = window.WebRoom && !invite && !saved() && waiting(); if (w) { pick = { ...pick, ...w.pick, opp: 'net' }; ol = { v: 1, st: 'wait', gid: w.gid, n: myNick(), mode: pick.mode }; } if (saved() || invite) pick.opp = 'net'; menu(true); } requestAnimationFrame(loop); };
try { window.claude?.hot?.snapshot?.(() => phase === 'roll' || phase === 'swing' ? {} : { g: JSON.parse(JSON.stringify(g)), pick, ang }); } catch (e) {}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
document.fonts?.ready?.then(() => { brand.material.map = brandTex(); brand.material.needsUpdate = true; meshes.forEach((m, id) => { m.material.map = ballTex(id); m.material.needsUpdate = true; }); });
window.__pool = { get g() { return g; }, get ang() { return ang; }, get net() { return net; }, get phase() { return phase; }, get power() { return power; }, get aimed() { return aimed; }, aim(a) { ang = a; dirty = true; }, frame, get info() { return gl.info.render; } };
}
}
