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
    dt: 1 / 3000
  };
  const R = C.R, HL = C.HL, HW = C.HW, sN = C.noseSin, cN = Math.sqrt(1 - sN * sN), Rc = R * cN;

  // ---- table geometry -------------------------------------------------
  const DEPTH = 0.05, CM = 0.0827, SM = 0.0648;
  const rad = d => d * Math.PI / 180, ca = Math.cos, sa = Math.sin;
  const cLen = DEPTH / sa(rad(38)), sLen = DEPTH / sa(rad(76));
  const pockets = [], cushions = [], segs = [];
  for (const x of [-1, 1]) for (const y of [-1, 1])
    pockets.push({ x: x * (HL + 0.026), y: y * (HW + 0.026), r: 0.06, ax: x * (HL - 0.012), ay: y * (HW - 0.012), dx: x * Math.SQRT1_2, dy: y * Math.SQRT1_2 });
  for (const y of [-1, 1]) pockets.push({ x: 0, y: y * (HW + 0.063), r: 0.058, ax: 0, ay: y * (HW + 0.02), dx: 0, dy: y, side: true });
  for (const x of [-1, 1]) for (const y of [-1, 1]) cushions.push([
    [x * (SM - sLen * ca(rad(76))), y * (HW + DEPTH)], [x * SM, y * HW],
    [x * (HL - CM), y * HW], [x * (HL - CM + cLen * ca(rad(38))), y * (HW + DEPTH)]]);
  for (const x of [-1, 1]) { const e = HW - CM + cLen * ca(rad(38));
    cushions.push([[x * (HL + DEPTH), -e], [x * HL, -(HW - CM)], [x * HL, HW - CM], [x * (HL + DEPTH), e]]); }
  for (const c of cushions) for (let i = 0; i < 3; i++)
    segs.push({ x: c[i][0], y: c[i][1], dx: c[i + 1][0] - c[i][0], dy: c[i + 1][1] - c[i][1], face: i !== 1 });
  for (const s of segs) s.l2 = s.dx * s.dx + s.dy * s.dy;

  // ---- world ----------------------------------------------------------
  const ball = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, on: true, m: false, pocket: -1, q: [1, 0, 0, 0] });
  const world = balls => ({ balls, ev: [], t: 0 });
  const clone = w => world(w.balls.map(b => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz, on: b.on, m: b.m, pocket: b.pocket, q: null })));

  function rack(rnd) {
    rnd = rnd || Math.random;
    const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const so = shuf([1, 2, 3, 4, 5, 6, 7]), st = shuf([9, 10, 11, 12, 13, 14, 15]);
    const cor = shuf([so.pop(), st.pop()]), rest = shuf(so.concat(st)), out = [ball(0, -HL / 2, 0)];
    for (let r = 0, k = 0; r < 5; r++) for (let i = 0; i <= r; i++, k++) {
      const id = k === 4 ? 8 : k === 10 ? cor[0] : k === 14 ? cor[1] : rest.pop(), gap = 2 * R + 0.00012;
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
    const g = C.g, ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.hypot(ux, uy);
    if (u > 3.5 * C.muSlide * g * dt) {           // sliding
      const ax = -C.muSlide * g * ux / u, ay = -C.muSlide * g * uy / u;
      b.x += b.vx * dt + ax * dt * dt / 2; b.y += b.vy * dt + ay * dt * dt / 2;
      b.vx += ax * dt; b.vy += ay * dt;
      b.wx += 2.5 * ay / R * dt; b.wy -= 2.5 * ax / R * dt;
    } else {                                      // rolling
      b.vx -= ux * 2 / 7; b.vy -= uy * 2 / 7;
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
        const mu = C.muBallA + C.muBallB * Math.exp(-C.muBallC * s), f = Math.min(mu * J, s / 7);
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
    const e = Math.max(0.6, 0.92 - 0.035 * vn) * (s.face ? 0.85 : 1), J = (1 + e) * vn * cN;
    const s1 = vt + R * (b.wz * cN - wn * sN), s2 = -sN * vn - R * wt, sl = Math.hypot(s1, s2);
    let f1 = 0, f2 = 0;
    if (sl > 1e-9) { const f = Math.min(C.muRail * J, sl * 2 / 7); f1 = -f * s1 / sl; f2 = -f * s2 / sl; }
    const n2 = Math.min(0, vn - cN * J - sN * f2), t2 = vt + f1, k = 2.5 / R, wn2 = wn - k * sN * f1, wt2 = wt - k * f2;
    b.vx = n2 * nx - t2 * ny; b.vy = n2 * ny + t2 * nx;
    b.wx = wn2 * nx - wt2 * ny; b.wy = wn2 * ny + wt2 * nx; b.wz += k * cN * f1;
    if (vn > 0.01) w.ev.push({ k: 'rail', a: b.id, v: vn, t: w.t });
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
  function energy(w) { let e = 0; for (const b of w.balls) if (b.on) e += (b.vx * b.vx + b.vy * b.vy) / 2 + R * R / 5 * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz); return e; }
  function spinBall(b, dt) { // visual orientation
    const w = Math.hypot(b.wx, b.wy, b.wz); if (w < 1e-6) return;
    const h = w * dt / 2, s = sa(h) / w, c = ca(h), x = b.wx * s, y = b.wy * s, z = b.wz * s, [W, X, Y, Z] = b.q;
    const q = [c * W - x * X - y * Y - z * Z, c * X + x * W + y * Z - z * Y, c * Y - x * Z + y * W + z * X, c * Z + x * Y - y * X + z * W];
    const l = Math.hypot(...q); b.q = q.map(v => v / l);
  }
  return { C, pockets, cushions, ball, world, clone, rack, strike, step, run, energy, spinBall };
})();
