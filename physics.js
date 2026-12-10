/* Pool physics. SI units (metres, seconds, radians). x along the table, y across it, z up.
   Each ball has full 3D spin. Every tunable number is in Pool.C. */
var Pool = (function () {
  'use strict';
  const C = {
    R: 0.028575,        // ball radius, 2 1/4 in
    HL: 1.27, HW: 0.635,// half of a 9-foot playing surface, nose to nose
    g: 9.81,
    muSlide: 0.20,      // ball sliding on cloth
    muRoll: 0.010,      // ball rolling on cloth
    spinDecay: 10,      // side-spin lost to cloth, rad/s per second
    eBall: 0.95,        // ball-ball restitution
    muBallA: 0.00995, muBallB: 0.108, muBallC: 1.088, // ball-ball friction falls with slip speed
    muRail: 0.20, noseSin: 0.27,  // cushion friction; nose touches 27% of R above centre
    cueMassRatio: 0.315,          // ball mass / cue mass
    squirt: 0.035,                // radians of cue-ball deflection per R of side offset
    cueTilt: 0.05,                // a cue is never perfectly level
    grip: 1,                      // dirty balls grab each other more
    rail: 1,                      // cushion liveliness, 1 = new rubber
    leanX: 0, leanY: 0,           // slope of the bed (rise over run)
    dipX: 0, dipY: 0, dipZ: 0, dipS: 0.3, // one low spot in the slate: where, how deep, how wide
    dt: 1 / 3000
  };
  let HL = C.HL, HW = C.HW;
  const R = C.R, sN = C.noseSin, cN = Math.sqrt(1 - sN * sN), Rc = R * cN;

  // ---- table geometry -------------------------------------------------
  const DEPTH = 0.05, CM = 0.0827, SM = 0.0648;
  const rad = d => d * Math.PI / 180, ca = Math.cos, sa = Math.sin;
  const cLen = DEPTH / sa(rad(38)), sLen = DEPTH / sa(rad(76));
  const pockets = [], cushions = [], segs = [];
  function layout(hl, hw) { // put the pockets and cushions where this size of table has them
  C.HL = HL = hl; C.HW = HW = hw; pockets.length = cushions.length = segs.length = 0;
  for (const x of [-1, 1]) for (const y of [-1, 1])
    pockets.push({ x: x * (HL + 0.026), y: y * (HW + 0.026), r: 0.06, ax: x * (HL - 0.012), ay: y * (HW - 0.012), dx: x * Math.SQRT1_2, dy: y * Math.SQRT1_2 });
  for (const y of [-1, 1]) pockets.push({ x: 0, y: y * (HW + 0.063), r: 0.058, ax: 0, ay: y * (HW + 0.02), dx: 0, dy: y, side: true });
  for (const x of [-1, 1]) for (const y of [-1, 1]) cushions.push([
    [x * (SM - sLen * ca(rad(76))), y * (HW + DEPTH)], [x * SM, y * HW],
    [x * (HL - CM), y * HW], [x * (HL - CM + cLen * ca(rad(38))), y * (HW + DEPTH)]]);
  for (const x of [-1, 1]) { const e = HW - CM + cLen * ca(rad(38));
    cushions.push([[x * (HL + DEPTH), -e], [x * HL, -(HW - CM)], [x * HL, HW - CM], [x * (HL + DEPTH), e]]); }
  for (const c of cushions) for (let i = 0; i < 3; i++)
    segs.push({ c: cushions.indexOf(c), e: 1, x: c[i][0], y: c[i][1], dx: c[i + 1][0] - c[i][0], dy: c[i + 1][1] - c[i][1], face: i !== 1 });
  for (const s of segs) s.l2 = s.dx * s.dx + s.dy * s.dy;
  }
  layout(HL, HW);

  // ---- tables and felt -------------------------------------------------
  /* Felt sets how the ball travels: fresh worsted cloth is slick and fast, dirt and chalk make it slow and grabby.
     Table sets the cushions and how level the bed is. lean and dip are ranges; the seed fixes where inside them. */
  const FELTS = {
    new: { muRoll: 0.0075, muSlide: 0.18, spinDecay: 8.5, grip: 0.95 },
    mid: { muRoll: 0.010, muSlide: 0.2, spinDecay: 10, grip: 1 },
    worn: { muRoll: 0.013, muSlide: 0.215, spinDecay: 11.5, grip: 1.15 },
    dirty: { muRoll: 0.016, muSlide: 0.235, spinDecay: 14, grip: 1.45 }
  };
  const FT9 = [1.27, 0.635], FT7 = [0.9906, 0.4953]; // half the playing surface: 50 x 100 in, 39 x 78 in
  const TABLES = {
    pro: { size: FT9, felt: 'mid', rail: 1, dead: 1, lean: [0, 0], dip: 0 },
    home: { size: FT9, felt: 'new', rail: 0.975, dead: 1, lean: [0.0001, 0.0004], dip: 0 },
    bar: { size: FT7, felt: 'dirty', rail: 0.93, dead: 0.9, lean: [0.0008, 0.0016], dip: 0.0004 },
    old: { size: FT9, felt: 'worn', rail: 0.9, dead: 0.87, lean: [0.0013, 0.0024], dip: 0.0007 }
  };
  const tableOf = t => { const id = t && Object.prototype.hasOwnProperty.call(TABLES, t.id) ? t.id : 'pro', f = t && Object.prototype.hasOwnProperty.call(FELTS, t.f) ? t.f : TABLES[id].felt, n = t && Number.isFinite(t.s) ? Math.abs(Math.floor(t.s)) % 1000 : 0; return { id, f, s: n }; };
  function setTable(t) {
    t = tableOf(t); const k = TABLES[t.id]; if (HL !== k.size[0]) layout(...k.size); const h = n => ((t.s * 7919 + n * 104729) % 1000) / 1000, a = h(1) * 2 * Math.PI, m = k.lean[0] + (k.lean[1] - k.lean[0]) * h(2);
    Object.assign(C, FELTS[t.f], { rail: k.rail, leanX: m * ca(a), leanY: m * sa(a), dipZ: k.dip, dipX: (h(3) - 0.5) * HL * 1.4, dipY: (h(4) - 0.5) * HW * 1.2 });
    const dead = Math.floor(h(5) * 6); for (const s of segs) s.e = s.c === dead ? k.dead : 1; return t;
  }
  // how high the bed is at a point, and the pull of its slope
  const height = (x, y) => C.leanX * x + C.leanY * y - (C.dipZ ? C.dipZ * Math.exp(-((x - C.dipX) ** 2 + (y - C.dipY) ** 2) / (2 * C.dipS * C.dipS)) : 0);

  // ---- world ----------------------------------------------------------
  const ball = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, on: true, m: false, pocket: -1, q: [1, 0, 0, 0] });
  const world = balls => ({ balls, ev: [], t: 0 });
  const clone = w => world(w.balls.map(b => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz, on: b.on, m: b.m, pocket: b.pocket, q: null })));

  function rack(rnd) {
    rnd = rnd || Math.random;
    const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    // 8 in the middle, a solid and a stripe in the back corners, no two balls of a colour touching, three different corner colours
    const at = []; for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) at.push([r * 0.866, i - r / 2]);
    const near = []; at.forEach((s, k) => at.forEach((t, n) => { if (n > k && Math.hypot(s[0] - t[0], s[1] - t[1]) < 1.1) near.push([k, n]); })); near.push([0, 10], [0, 14], [10, 14]);
    let ids; for (let tries = 0; tries < 5000; tries++) {
      const so = shuf([1, 2, 3, 4, 5, 6, 7]), st = shuf([9, 10, 11, 12, 13, 14, 15]), cor = shuf([so.pop(), st.pop()]), rest = shuf(so.concat(st));
      ids = at.map((s, k) => k === 4 ? 8 : k === 10 ? cor[0] : k === 14 ? cor[1] : rest.pop()); if (near.every(([k, n]) => ids[k] % 8 !== ids[n] % 8)) break;
    }
    const out = [ball(0, -HL / 2, 0)];
    for (let r = 0, k = 0; r < 5; r++) for (let i = 0; i <= r; i++, k++) {
      const id = ids[k], gap = 2 * R + 0.00012;
      const j = () => (rnd() - 0.5) * 0.00008;   // no rack is perfectly tight
      const b = ball(id, HL / 2 + r * gap * 0.8660254 + j(), (i - r / 2) * gap + j());
      const u = rnd() * 6.283, v = Math.acos(2 * rnd() - 1) / 2; b.q = [ca(v), sa(v) * ca(u), sa(v) * sa(u), 0];
      out.push(b);
    }
    return out.sort((p, q) => p.id - q.id);
  }

  /* Cue strike. v = cue-ball speed on a centre hit; a = tip offset right, b = up (fractions of R);
     elev = cue elevation in radians. */
  function strike(bl, ang, v, a, b, elev) {
    const el = Math.max(C.cueTilt, elev || 0), k = 1 + C.cueMassRatio;
    const sp = v * k / (k + 2.5 * (a * a + b * b));
    const th = ang + C.squirt * a, dx = ca(th), dy = sa(th), w = 2.5 * sp / R;
    bl.vx = sp * ca(el) * dx; bl.vy = sp * ca(el) * dy;
    bl.wx = w * (a * sa(el) * dx - b * dy);
    bl.wy = w * (a * sa(el) * dy + b * dx);
    bl.wz = w * a * ca(el);
    bl.m = true;
  }

  function move(b, dt) {
    const g = C.g; let gx = 0, gy = 0;
    if (C.leanX || C.leanY || C.dipZ) { gx = -g * C.leanX; gy = -g * C.leanY; if (C.dipZ) { const px = b.x - C.dipX, py = b.y - C.dipY, k = g * C.dipZ / (C.dipS * C.dipS) * Math.exp(-(px * px + py * py) / (2 * C.dipS * C.dipS)); gx -= k * px; gy -= k * py; } }
    const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.hypot(ux, uy);
    if (u > 3.5 * C.muSlide * g * dt) {           // sliding
      const ax = -C.muSlide * g * ux / u, ay = -C.muSlide * g * uy / u;
      b.x += b.vx * dt + ax * dt * dt / 2; b.y += b.vy * dt + ay * dt * dt / 2;
      b.vx += (ax + gx) * dt; b.vy += (ay + gy) * dt;
      b.wx += 2.5 * ay / R * dt; b.wy -= 2.5 * ax / R * dt;
    } else {                                      // rolling
      b.vx += gx * dt * 5 / 7 - ux * 2 / 7; b.vy += gy * dt * 5 / 7 - uy * 2 / 7;
      const s = Math.hypot(b.vx, b.vy), d = C.muRoll * g * dt;
      if (s <= d) b.vx = b.vy = 0;
      else { b.x += b.vx * dt; b.y += b.vy * dt; const f = (s - d) / s; b.vx *= f; b.vy *= f; }
      b.wy = b.vx / R; b.wx = -b.vy / R;
    }
    const z = C.spinDecay * dt;
    b.wz = Math.abs(b.wz) <= z ? 0 : b.wz - Math.sign(b.wz) * z;
    b.m = !!(b.vx || b.vy || b.wx || b.wy || b.wz);
  }

  function hitBalls(w, p, q, dt) {
    let dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
    if (d2 >= 4 * R * R) return false;
    const rx = p.vx - q.vx, ry = p.vy - q.vy;
    if (rx * dx + ry * dy <= 1e-9) {              // separating: only undo any overlap
      const d = Math.sqrt(d2), o = (2 * R - d) / 2; if (o > 1e-6) { p.x -= dx / d * o; p.y -= dy / d * o; q.x += dx / d * o; q.y += dy / d * o; }
      return false;
    }
    // rewind to the exact instant of contact
    const A = rx * rx + ry * ry, B = rx * dx + ry * dy, K = d2 - 4 * R * R;
    const t = Math.min(dt, (-B + Math.sqrt(Math.max(0, B * B - A * K))) / A);
    p.x -= p.vx * t; p.y -= p.vy * t; q.x -= q.vx * t; q.y -= q.vy * t;
    dx = q.x - p.x; dy = q.y - p.y; const d = Math.hypot(dx, dy), nx = dx / d, ny = dy / d;
    const vn = rx * nx + ry * ny;
    if (vn > 0) {
      const J = (1 + C.eBall) / 2 * vn, ox = p.wx + q.wx, oy = p.wy + q.wy, oz = p.wz + q.wz;
      const st = -rx * ny + ry * nx + R * oz, sz = R * (ox * ny - oy * nx), s = Math.hypot(st, sz);
      let ft = 0, fz = 0;
      if (s > 1e-9) {
        const mu = C.grip * (C.muBallA + C.muBallB * Math.exp(-C.muBallC * s)), f = Math.min(mu * J, s / 7);
        ft = -f * st / s; fz = -f * sz / s;
      }
      p.vx += -J * nx - ft * ny; p.vy += -J * ny + ft * nx;
      q.vx += J * nx + ft * ny; q.vy += J * ny - ft * nx;
      const k = 2.5 / R;
      for (const b of [p, q]) { b.wz += k * ft; b.wx += k * fz * ny; b.wy -= k * fz * nx; b.m = true; }
      w.ev.push({ k: 'ball', a: p.id, b: q.id, v: vn, t: w.t, x: p.x, y: p.y });
    }
    p.x += p.vx * t; p.y += p.vy * t; q.x += q.vx * t; q.y += q.vy * t;
    return true;
  }

  function hitRail(w, b, s) {
    let u = ((b.x - s.x) * s.dx + (b.y - s.y) * s.dy) / s.l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
    const ex = s.x + u * s.dx - b.x, ey = s.y + u * s.dy - b.y, d2 = ex * ex + ey * ey;
    if (d2 >= Rc * Rc || d2 < 1e-12) return;
    const d = Math.sqrt(d2), nx = ex / d, ny = ey / d;
    b.x -= nx * (Rc - d); b.y -= ny * (Rc - d);
    const vn = b.vx * nx + b.vy * ny; if (vn <= 1e-6) return;
    const vt = -b.vx * ny + b.vy * nx, wn = b.wx * nx + b.wy * ny, wt = -b.wx * ny + b.wy * nx;
    const e = Math.max(0.6, 0.92 - 0.035 * vn) * (s.face ? 0.85 : 1) * C.rail * s.e, J = (1 + e) * vn * cN;
    const s1 = vt + R * (b.wz * cN - wn * sN), s2 = -sN * vn - R * wt, sl = Math.hypot(s1, s2);
    let f1 = 0, f2 = 0;
    if (sl > 1e-9) { const f = Math.min(C.muRail * J, sl * 2 / 7); f1 = -f * s1 / sl; f2 = -f * s2 / sl; }
    const n2 = Math.min(0, vn - cN * J - sN * f2), t2 = vt + f1, k = 2.5 / R, wn2 = wn - k * sN * f1, wt2 = wt - k * f2;
    b.vx = n2 * nx - t2 * ny; b.vy = n2 * ny + t2 * nx;
    b.wx = wn2 * nx - wt2 * ny; b.wy = wn2 * ny + wt2 * nx; b.wz += k * cN * f1;
    if (vn > 0.01) w.ev.push({ k: 'rail', a: b.id, v: vn, t: w.t, x: b.x, y: b.y });
  }

  function step(w, dt) {
    const bs = w.balls, n = bs.length; w.t += dt;
    for (const b of bs) if (b.on && b.m) move(b, dt);
    for (let pass = 0, again = true; again && pass < 5; pass++) {
      again = false;
      for (let i = 0; i < n; i++) { const p = bs[i]; if (!p.on) continue;
        for (let j = i + 1; j < n; j++) { const q = bs[j];
          if (!q.on || !(p.m || q.m)) continue;
          const dx = q.x - p.x; if (dx > 2 * R || dx < -2 * R) continue;
          if (hitBalls(w, p, q, dt)) again = true; } }
    }
    let moving = false;
    for (const b of bs) {
      if (!b.on || !b.m) continue;
      moving = true;
      if (Math.abs(b.x) > HL - R || Math.abs(b.y) > HW - R) {
        for (const s of segs) hitRail(w, b, s);
        for (let i = 0; i < 6; i++) { const p = pockets[i], x = b.x - p.x, y = b.y - p.y;
          const out = Math.abs(b.x) > HL + 0.06 || Math.abs(b.y) > HW + 0.075;
          if (x * x + y * y < p.r * p.r || (out && x * x + y * y < 0.04)) {
            b.on = false; b.m = false; b.pocket = i; w.ev.push({ k: 'pot', a: b.id, p: i, v: Math.hypot(b.vx, b.vy), t: w.t }); break; } }
      }
    }
    return moving;
  }

  function run(w, max, stop) { const n = (max || 30) / C.dt; for (let i = 0; i < n; i++) { if (!step(w, C.dt)) return true; if (stop && stop(w)) return false; } return false; }
  function energy(w) { let e = 0; for (const b of w.balls) if (b.on) e += C.g * height(b.x, b.y) + (b.vx * b.vx + b.vy * b.vy) / 2 + R * R / 5 * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz); return e; }
  function spinBall(b, dt) { // visual orientation
    const w = Math.hypot(b.wx, b.wy, b.wz); if (w < 1e-6) return;
    const h = w * dt / 2, s = sa(h) / w, c = ca(h), x = b.wx * s, y = b.wy * s, z = b.wz * s, [W, X, Y, Z] = b.q;
    const q = [c * W - x * X - y * Y - z * Z, c * X + x * W + y * Z - z * Y, c * Y - x * Z + y * W + z * X, c * Z + x * Y - y * X + z * W];
    const l = Math.hypot(...q); b.q = q.map(v => v / l);
  }
  return { C, TABLES, FELTS, tableOf, setTable, height, pockets, cushions, ball, world, clone, rack, strike, step, run, energy, spinBall };
})();
