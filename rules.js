/* Colors / Rocks / 8-ball / 9-ball rules and the computer player. No drawing in here. */
var Rules = (function () {
  'use strict';
  const { C, pockets, world, clone, strike, step } = Pool, R = C.R;
  const type = id => id === 8 ? 'eight' : id < 8 ? 'solid' : 'stripe';
  /* COLORS: no 8 ball. A turn is two shots. The shooter picks a colour by hitting it first; that team then stays on
     that colour until both of its balls are down. After the break every shot is called (ball and pocket).
     Both balls of a colour on back-to-back shots of one turn = 1 point; both in one shot = 2 points.
     A ball whose partner is gone is a ROGUE: either team may play it at any time, it never scores and locks nobody.
     (Right after a team sinks the first of a pair, the partner is still live for that team's second shot.)
     Play until the table is clear. Most points wins; equal points go to whoever sank more called balls.
     Balls that drop uncalled, on a foul or on the break stay down and count for nobody. */
  /* ROCKS (mode 'r'): no 8 ball, race to a target score over as many racks as it takes. An inning lasts until a miss.
     Pocket a pair on consecutive shots for 1 point, or in one shot for 2 (break included). Any single ball is a rock:
     no points, but sinking one between points keeps the inning going. After the first ball of a pair, the next shot must
     go at its mate. The target colour only has to be touched by some ball, so kicks, caroms and combos are fine.
     lv per player: 0 calls the colour, 1 calls a pocket for the target ball, 2 (Pro) calls both balls up front.
     tgt per player: 25%, 50% or 100% of the Pro target. pend: colours with one ball down from this player's break. */
  const color = id => id > 8 ? id - 8 : id;
  const COLORS = ['', 'yellow', 'blue', 'red', 'purple', 'orange', 'green', 'maroon'];
  const onTable = w => w.balls.filter(b => b.on && b.id).map(b => b.id);

  function rack9() {
    const b = Pool.rack().filter(x => x.id < 10), gap = 2 * R + 0.00012, rest = [2, 3, 4, 5, 6, 7, 8].sort(() => Math.random() - 0.5);
    [1, 2, 3, 2, 1].forEach((n, r) => { for (let i = 0; i < n; i++) {
      const id = r === 0 ? 1 : r === 2 && i === 1 ? 9 : rest.pop(), o = b.find(x => x.id === id);
      o.x = (C.HL / 2) + r * gap * 0.8660254; o.y = (i - (n - 1) / 2) * gap; } });
    return b;
  }
  function rackColors() { // the ball from the middle of the back row fills the 8's spot
    const all = Pool.rack(), b8 = all.find(b => b.id === 8), m = all.filter(b => b.id && b.x > (C.HL / 2) + 3.5 * 2 * R * 0.866).sort((p, q) => Math.abs(p.y) - Math.abs(q.y))[0];
    m.x = b8.x; m.y = b8.y; return all.filter(b => b.id !== 8);
  }
  function rackRocks() { // random, centre spot empty and over the foot spot, no same-colour neighbours, no matching back corners
    const gap = 2 * R + 0.00012, spots = []; for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) if (!(r === 2 && i === 1)) spots.push([r, i, (C.HL / 2) + (r - 2) * gap * 0.8660254, (i - r / 2) * gap]);
    const ids = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15], corner = spots.map((s, k) => s[0] === 0 || (s[0] === 4 && (s[1] === 0 || s[1] === 4)) ? k : -1).filter(k => k >= 0);
    for (;;) {
      for (let k = 13; k > 0; k--) { const n = Math.floor(Math.random() * (k + 1)); [ids[k], ids[n]] = [ids[n], ids[k]]; }
      const bad = ids.some((a, k) => ids.some((b, n) => n > k && color(a) === color(b) && (Math.hypot(spots[k][2] - spots[n][2], spots[k][3] - spots[n][3]) < gap * 1.1 || (corner.includes(k) && corner.includes(n))))); if (!bad) break;
    }
    const all = Pool.rack().filter(b => b.id !== 8); for (const b of all) if (b.id) { const s = spots[ids.indexOf(b.id)]; b.x = s[2]; b.y = s[3]; } return all;
  }
  const rackFor = mode => mode === 'r' ? rackRocks() : mode === 'c' ? rackColors() : mode === '9' ? rack9() : Pool.rack();
  const goal = (pro, lv) => Math.max(1, Math.round(pro * [0.25, 0.5, 1][lv]));
  function fresh(mode, opp, level, o) {
    const lv = o && o.lv || [1, 1], pro = o && o.pro || 12;
    const tb = Pool.setTable(o && o.tb); // sets the table size before the balls are racked
    return { log: [], ms: 0, tb, lv: lv.slice(), tgt: lv.map(l => goal(pro, l)), pend: [], rk: 1, mode, opp, level, turn: 0, groups: [null, null], broken: false, inHand: true, kitchen: true, over: false, shots: 0, potted: 0, color: [0, 0], score: [0, 0], sunk: [0, 0], call: [], chain: 0, left: 2, w: world(rackFor(mode)) };
  }
  const rogue = (g, ids, id) => (g.mode === 'c' || g.mode === 'r') && g.chain !== color(id) && !(g.pend || []).includes(color(id)) && ids.filter(i => color(i) === color(id)).length === 1;
  // balls the shooter may legally hit first
  function targets(g, ids) {
    ids = ids || onTable(g.w);
    if (g.mode === '9') return ids.length ? [Math.min(...ids)] : [];
    if (g.mode === 'p' || !g.broken) return ids;
    if (g.mode === 'r') { const k = g.chain || (g.call.length ? color(g.call[0].id) : 0), own = ids.filter(i => color(i) === k); return own.length ? own : ids; }
    if (g.mode === 'c') {
      const k = g.color[g.turn], ok = k ? ids.filter(i => color(i) === k || rogue(g, ids, i)) : ids, set = ok.some(i => color(i) === k) ? ok : ids;
      const called = g.call.length ? set.filter(i => color(i) === color(g.call[0].id)) : []; return called.length ? called : set;
    }
    const grp = g.groups[g.turn]; if (!grp) return ids.filter(i => i !== 8);
    const own = ids.filter(i => type(i) === grp); return own.length ? own : ids.filter(i => i === 8);
  }
  // what a finished shot means
  function judge(g, ev, before) {
    const fi = ev.findIndex(e => e.k === 'ball' && e.a === 0), first = fi < 0 ? 0 : ev[fi].b;
    const pots = ev.filter(e => e.k === 'pot').map(e => e.a), scratch = pots.includes(0), obj = pots.filter(i => i);
    const legal = targets(g, before), r = { pots: obj, scratch, first, foul: '', cont: false, win: false, lose: false, respot: [], group: null };
    if (g.mode === 'p') { r.foul = scratch ? 'Cue ball in the pocket' : ''; r.cont = true; return r; }
    if (g.mode === 'r') return judgeRocks(g, ev, before, r, fi);
    if (scratch) r.foul = 'Cue ball in the pocket';
    else if (!first) r.foul = 'No ball hit';
    else if (!legal.includes(first)) r.foul = g.mode === 'c' ? 'Hit ' + COLORS[color(first)] + ' first, not ' + COLORS[g.call.length && legal.includes(g.call[0].id) ? color(g.call[0].id) : g.color[g.turn] || color(legal[0])] : first === 8 ? 'Hit the 8 too early' : g.mode === '9' ? 'Hit the ' + first + ' first, not the ' + legal[0] : 'Hit the wrong ball first';
    else if (!ev.slice(fi).some(e => e.k === 'rail' || e.k === 'pot')) r.foul = 'No ball reached a cushion';
    if (g.mode === 'c') {
      if (g.broken && !r.foul && color(first) !== g.color[g.turn] && !rogue(g, before, first)) r.pick = color(first);
      r.made = r.foul || !g.broken ? [] : g.call.filter(c => ev.some(e => e.k === 'pot' && e.a === c.id && e.p === c.p)).map(c => c.id);
      r.rogue = r.made.length === 1 && rogue(g, before, r.made[0]);
      r.points = r.made.length === 2 ? 2 : r.made.length === 1 && g.chain === color(r.made[0]) ? 1 : 0;
      r.cont = !r.foul && g.left > 1; return r;
    }
    if (g.mode === '9') {
      if (obj.includes(9)) { if (r.foul) r.respot.push(9); else r.win = true; }
      r.cont = !r.foul && obj.length > 0; return r;
    }
    if (obj.includes(8)) {
      if (!g.broken) r.respot.push(8);
      else if (!r.foul && legal.length === 1 && legal[0] === 8) r.win = true; else r.lose = true;
    }
    const grp = g.groups[g.turn], mine = obj.filter(i => i !== 8 && (!grp || type(i) === grp));
    r.uncalled = g.broken ? mine.filter(i => isCombo(ev, i) && !(g.call || []).some(c => c.id === i)) : []; // 8-ball: a combo only counts if it was called
    const non8 = obj.filter(i => i !== 8 && !r.uncalled.includes(i));
    if (g.broken && !grp && !r.foul && non8.length) r.group = type(non8[0]);
    r.cont = !r.foul && (grp ? non8.some(i => type(i) === grp) : g.broken ? non8.length > 0 : obj.length > 0);
    return r;
  }
  // potted without the cue ball ever touching it
  function isCombo(ev, id) { const end = ev.findIndex(e => e.k === 'pot' && e.a === id); return !ev.slice(0, end).some(e => e.k === 'ball' && ((e.a === 0 && e.b === id) || (e.b === 0 && e.a === id))); }
  function judgeRocks(g, ev, before, r, fi) {
    const k = g.chain || (g.call.length ? color(g.call[0].id) : 0), lv = g.lv[g.turn], down = ev.filter(e => e.k === 'pot' && e.a), moved = fi < 0 ? [] : ev.slice(fi);
    r.made = []; r.points = 0; r.pend = []; r.chain = 0;
    if (r.scratch) r.foul = 'Cue ball in the pocket';
    else if (fi < 0) r.foul = 'No ball hit';
    else if (!g.broken) { if (!down.length && new Set(moved.filter(e => e.k === 'rail' && e.a).map(e => e.a)).size < 3) r.foul = 'Weak break, under three balls to a rail'; }
    else if (!ev.some(e => e.k === 'ball' && ((e.a && color(e.a) === k) || color(e.b) === k))) r.foul = 'No ball touched ' + (COLORS[k] || 'your color');
    else if (!moved.some(e => e.k === 'rail' || e.k === 'pot')) r.foul = 'No ball reached a cushion';
    if (r.foul) return r;
    if (!g.broken) { // pairs on the break score; singles can be claimed by the very next shots
      for (let c = 1; c < 8; c++) { const n = r.pots.filter(i => color(i) === c).length; if (n === 2) r.points += 2; else if (n === 1) r.pend.push(c); }
      r.cont = r.pots.length > 0; return r;
    }
    const own = down.filter(e => color(e.a) === k), good = e => g.call.some(c => c.id === e.a && c.p === e.p), was = before.filter(i => color(i) === k).length;
    r.made = (lv === 0 ? own : lv === 1 ? (own.some(good) ? own : []) : own.filter(good)).map(e => e.a);
    const live = g.chain === k || (g.pend || []).includes(k);
    r.points = r.made.length === 2 ? 2 : r.made.length === 1 && was === 1 && live ? 1 : 0;
    r.rogue = r.made.length === 1 && was === 1 && !live; r.cont = r.made.length > 0;
    if (r.cont) { if (r.made.length === 1 && was === 2 && own.length === 1) r.chain = k; if ((g.pend || []).includes(k)) r.pend = g.pend.filter(c => c !== k && !r.pots.some(i => color(i) === c)); }
    return r;
  }
  function settleRocks(g, r, t) {
    g.score[t] += r.points; g.chain = r.chain; g.pend = r.pend;
    g.call = r.chain && g.lv[t] === 2 ? g.call.filter(c => !r.pots.includes(c.id) && color(c.id) === r.chain) : []; g.lock = g.call.length > 0;
    if (g.score[t] >= g.tgt[t]) { g.over = true; g.winner = t; return r; }
    const ids = onTable(g.w), pair = ids.some(i => ids.some(q => q !== i && color(q) === color(i)));
    if (!pair && !g.chain && !g.pend.length) { // nothing left to score: next rack
      g.turn = r.points ? t : 1 - t; g.w = world(rackRocks()); g.broken = false; g.inHand = g.kitchen = true; g.rk++; g.call = []; g.lock = false; r.rerack = true;
    } else if (!r.cont) g.turn = 1 - t;
    return r;
  }
  const free = (w, x, y, skip) => Math.abs(x) <= C.HL - R && Math.abs(y) <= C.HW - R && !w.balls.some(b => b.on && b.id !== skip && Math.hypot(b.x - x, b.y - y) < 2 * R + 1e-4);
  function put(w, id, x, y, dir) { const b = w.balls.find(q => q.id === id); while (!free(w, x, y, id) && Math.abs(x) < C.HL) x += dir * 0.004;
    Object.assign(b, { x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, on: true, m: false, pocket: -1 }); }
  // ---- the lag: each player in turn shoots to the far rail and back, closest to the near rail breaks
  function lagSet(g) { for (const b of g.w.balls) { b.on = b.id === 0; b.vx = b.vy = b.wx = b.wy = b.wz = 0; b.m = false; } Object.assign(g.w.balls[0], { x: -C.HL / 2, y: g.turn ? 0.2 : -0.2, pocket: -1 }); g.broken = g.inHand = g.kitchen = false; }
  function startLag(g) { g.turn = 0; g.lag = { d: [null, null], at: [null, null] }; lagSet(g); return g; }
  function lagResult(w) { // distance left to the near rail, or why it does not count
    const c = w.balls[0]; let foot = false, head = false, why = '';
    for (const e of w.ev) { if (e.k === 'pot') why = 'it went in a pocket'; else if (e.k === 'rail' && !e.a) { if (e.x > C.HL - R - 0.03) { if (head) why = why || 'it hit the far rail twice'; foot = true; } else if (e.x < -C.HL + R + 0.03) head = true; else why = why || 'it hit a side rail'; } }
    if (!foot) why = why || 'it did not reach the far rail';
    return { d: Math.max(0, c.x + C.HL - R), why };
  }
  function settleLag(g, ev) {
    const t = g.turn, q = lagResult({ balls: g.w.balls, ev }), L = g.lag, r = { pots: [], foul: '', cont: false, win: false, lose: false, lag: { d: q.d, why: q.why, won: -1, again: false } };
    L.d[t] = q.why ? 99 : q.d; L.at[t] = q.why ? null : [g.w.balls[0].x, g.w.balls[0].y];
    if (!t) { g.turn = 1; lagSet(g); return r; }
    if (Math.abs(L.d[0] - L.d[1]) < 0.001) { r.lag.again = true; startLag(g); return r; }
    r.lag.won = g.turn = L.d[0] < L.d[1] ? 0 : 1; g.lag = null; g.w = world(rackFor(g.mode)); g.inHand = g.kitchen = true; return r;
  }
  // the inning sheet: one line per visit to the table. n = points (balls in 8-ball), s = shots after the break, m = shots that kept the turn, b = balls sunk, f = fouls
  function settle(g, ev, before) {
    if (g.lag) return settleLag(g, ev);
    const t = g.turn, broke = g.broken, r = play(g, ev, before); if (g.mode === 'p') return r;
    let e = g.log[g.log.length - 1]; if (!e || e.p !== t) g.log.push(e = { p: t, n: 0, s: 0, m: 0, b: 0, f: 0 });
    const grp = g.groups[t], mine = r.pots.filter(i => i === 8 ? r.win : !grp || type(i) === grp);
    e.n += g.mode === '8' ? mine.length : r.points || 0; e.b += g.mode === '8' ? mine.length : r.pots.length; if (broke) { e.s++; if (r.cont || r.win) e.m++; } if (r.foul) e.f++;
    return r;
  }
  function stats(g, p) {
    const v = g.log.filter(e => e.p === p), sum = k => v.reduce((a, e) => a + e[k], 0);
    return { innings: v.length, total: sum('n'), best: v.reduce((a, e) => Math.max(a, e.n), 0), shots: sum('s'), made: sum('m'), balls: sum('b'), fouls: sum('f'), avg: v.length ? sum('n') / v.length : 0 };
  }
  // apply a shot's outcome, returns judge result
  function play(g, ev, before) {
    const r = judge(g, ev, before), t = g.turn;
    g.shots++; g.potted += r.pots.length;
    for (const id of r.respot) put(g.w, id, (C.HL / 2), 0, 1);
    if (r.group) { g.groups[t] = r.group; g.groups[1 - t] = r.group === 'solid' ? 'stripe' : 'solid'; }
    if (r.first || r.pots.length) g.broken = true;
    if (r.scratch) put(g.w, 0, -C.HL / 2, 0, -1);
    g.inHand = !!r.foul; g.kitchen = g.inHand && !g.broken; // every scratch or foul: ball in hand anywhere (behind the line only if the rack is still untouched)
    if (g.mode === 'r') return settleRocks(g, r, t);
    if (g.mode === 'c') {
      g.score[t] += r.points; g.sunk[t] += r.rogue ? 0 : r.made.length; if (r.pick) g.color[t] = r.pick;
      g.chain = r.cont && r.made.length === 1 && !r.rogue ? color(r.made[0]) : 0; g.call = [];
      const ids = onTable(g.w); g.color = g.color.map((c, team) => ids.filter(i => color(i) === c).length > 1 || (c && c === g.chain && team === t) ? c : 0); g.left = r.cont ? g.left - 1 : 2;
      if (!ids.length) { g.over = true; const d = g.score[0] - g.score[1] || g.sunk[0] - g.sunk[1]; g.winner = d === 0 ? -1 : d > 0 ? 0 : 1; return r; }
    }
    if (g.mode === '8') g.call = [];
    if (r.win || r.lose) { g.over = true; g.winner = r.win ? t : 1 - t; }
    else if (!r.cont) g.turn = 1 - t;
    return r;
  }

  // ---- computer player: plays candidate shots through the real physics -----------------
  const still = w => { for (const b of w.balls) if (b.on && (b.vx || b.vy || b.wx || b.wy)) return false; return true; };
  function simulate(w0, ang, v, a, b, max) {
    const w = clone(w0); strike(w.balls[0], ang, v, a, b, 0);
    for (let i = 0, n = (max || 16) / C.dt; i < n; i++) { if (!step(w, C.dt)) break; if (i % 60 === 59 && still(w)) break; }
    return w;
  }
  function clear(w, x0, y0, x1, y1, skip) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy);
    return !w.balls.some(b => { if (!b.on || skip.includes(b.id)) return false; const u = ((b.x - x0) * dx + (b.y - y0) * dy) / l; if (u < 0 || u > l) return false; return Math.abs((b.x - x0) * dy - (b.y - y0) * dx) / l < 2 * R * 0.97; });
  }
  function shots(w, ids, cx, cy) {
    const out = [];
    for (const id of ids) { const b = w.balls.find(q => q.id === id); if (!b.on) continue;
      for (const p of pockets) {
        const px = p.ax - b.x, py = p.ay - b.y, d2 = Math.hypot(px, py), gx = b.x - px / d2 * 2 * R, gy = b.y - py / d2 * 2 * R;
        const ax = gx - cx, ay = gy - cy, d1 = Math.hypot(ax, ay), cut = (ax * px + ay * py) / (d1 * d2), entry = (px * p.dx + py * p.dy) / d2;
        if (cut < 0.26 || entry < (p.side ? 0.55 : 0.35)) continue;
        if (!clear(w, cx, cy, gx, gy, [0, id]) || !clear(w, b.x, b.y, p.ax, p.ay, [0, id])) continue;
        out.push({ ang: Math.atan2(ay, ax), ease: cut * cut * entry / ((0.3 + d1) * (0.3 + d2)), d: d1 + d2 / cut, id });
      } }
    return out.sort((p, q) => q.ease - p.ease);
  }
  function rate(g, w, before) {
    const r = judge(g, w.ev, before); if (r.win) return 1e4; if (r.lose) return -1e4; if (r.foul) return -500;
    const c = w.balls[0], g2 = { ...g, w, call: [], broken: true, groups: g.groups.slice() };
    if (r.group) { g2.groups[g.turn] = r.group; g2.groups[1 - g.turn] = r.group === 'solid' ? 'stripe' : 'solid'; }
    if (g.mode === 'c') { g2.color = g.color.slice(); g2.chain = r.cont && r.made.length === 1 && !r.rogue ? color(r.made[0]) : 0; if (r.pick) g2.color[g.turn] = r.pick; }
    if (g.mode === 'r') { g2.chain = r.chain; g2.pend = r.pend; }
    if (!r.cont) g2.turn = 1 - g.turn;
    const s = shots(w, targets(g2), c.x, c.y), ease = s.length ? Math.min(s[0].ease, 3) : 0;
    if (g.mode === 'c' || g.mode === 'r') return r.points * 400 + (r.rogue ? 120 : r.made.length * 300) + (r.cont ? ease : -ease) * 60;
    return r.cont ? 300 + ease * 60 : -ease * 60;
  }
  function comboFor(g, w) { const grp = g.groups[g.turn], e = w.ev.find(e => e.k === 'pot' && e.a && e.a !== 8 && (!grp || type(e.a) === grp) && isCombo(w.ev, e.a)); return e ? [{ id: e.a, p: -1 }] : []; }
  // the computer calls what it expects to sink (its aim then wobbles like anyone's)
  function callFor(g, w) {
    if (g.mode === 'r') {
      if (g.lock && g.call.length) return g.call;
      const all = targets({ ...g, call: [] }), hit = w.ev.find(e => e.k === 'ball' && e.a === 0), pot = w.ev.find(e => e.k === 'pot' && e.a && all.includes(e.a)), k = color(pot ? pot.a : hit && all.includes(hit.b) ? hit.b : all[0]), lv = g.lv[g.turn];
      const own = all.filter(i => color(i) === k), from = id => { const e = w.ev.find(e => e.k === 'pot' && e.a === id); if (e) return e.p; const b = g.w.balls.find(q => q.id === id); return pockets.map((p, i) => [Math.hypot(p.x - b.x, p.y - b.y), i]).sort((a, b) => a[0] - b[0])[0][1]; };
      if (lv === 0) return [{ id: own[0], p: -1 }];
      if (lv === 1) { const id = pot ? pot.a : own[0]; return [{ id, p: from(id) }]; }
      return own.map(id => ({ id, p: from(id) }));
    }
    const hit = w.ev.find(e => e.k === 'ball' && e.a === 0), ids = targets({ ...g, call: [] }), k = hit && ids.includes(hit.b) ? color(hit.b) : color(ids[0]);
    const c = w.ev.filter(e => e.k === 'pot' && e.a && color(e.a) === k).map(e => ({ id: e.a, p: e.p }));
    return c.length ? c : [{ id: hit && color(hit.b) === k ? hit.b : ids.find(i => color(i) === k), p: 0 }];
  }
  // generator: yields often so the page stays smooth, returns {ang,v,a,b,place}
  function* think(g) {
    if (g.lag) { // find the speed that comes back closest, then wobble like anyone would
      let best = { d: 99, v: 3 }; for (let v = 1.6; v < 5.5; v += 0.15) { const q = lagResult(simulate(g.w, 0, v, 0, 0, 30)); if (!q.why && q.d < best.d) best = { d: q.d, v }; yield; }
      const z = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
      return { ang: 0, v: best.v * (1 + z * ({ easy: 0.06, medium: 0.03, hard: 0.012 }[g.level] || 0.06)), a: 0, b: 0, place: null, call: [] };
    }
    const w = clone(g.w), cue = w.balls[0], ids = targets(g), before = onTable(w), sure = { easy: 0, medium: 1, hard: 2 }[g.level] || 0;
    let place = null;
    if (!g.broken) { const y = (Math.random() - 0.5) * 0.3; return { ang: Math.atan2(-y, C.HL), v: 8.4 + sure * 0.4, a: 0, b: 0, place: g.inHand ? { x: -C.HL / 2, y } : null }; }
    if (g.inHand) {
      let best = -1; const tries = [[cue.x, cue.y]];
      for (let i = 0; i < 60; i++) tries.push([(Math.random() - 0.5) * 2 * (g.kitchen ? C.HL : C.HL - R), (Math.random() - 0.5) * 2 * (C.HW - R)]);
      for (const [x, y] of tries) { if (g.kitchen && x > -C.HL / 2) continue; if (!free(w, x, y, 0)) continue; const s = shots(w, ids, x, y); const e = s.length ? s[0].ease : 0; if (e > best) { best = e; place = { x, y }; } }
      if (place) { cue.x = place.x; cue.y = place.y; } yield;
    }
    let best = null; const look = (ang, v, b) => { const s = simulate(w, ang, v, 0, b), call = g.mode === 'c' || g.mode === 'r' ? callFor(g, s) : g.mode === '8' ? comboFor(g, s) : [], q = rate({ ...g, call }, s, before) - v * 2; if (!best || q > best.q) best = { q, ang, v, a: 0, b, place, call }; };
    const cand = shots(w, ids, cue.x, cue.y).slice(0, 3 + sure * 3);
    for (const c of cand) for (const off of [0, 0.006, -0.006, 0.014, -0.014]) {
      const base = Math.sqrt(0.6 + c.d * 1.6) + 0.5;
      for (const v of sure ? [base, base * 1.6] : [base]) for (const b of sure > 1 ? [0, -0.3, 0.3] : [0]) { look(c.ang + off, v, b); yield; }
      if (best && best.q > 330 && sure < 2) break;
    }
    if (!best || best.q < 100) { // no pot: safest legal hit, direct or off a cushion
      const aims = []; for (const id of ids) { const t = w.balls.find(q => q.id === id); aims.push(Math.atan2(t.y - cue.y, t.x - cue.x)); }
      for (let i = 0; i < 40; i++) aims.push(i / 40 * Math.PI * 2 + Math.random() * 0.1);
      for (const a of aims) { look(a, 2.6, 0); yield; if (best.q > 300) break; }
    }
    const gauss = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
    best.ang += gauss * [0.017, 0.007, 0.0015][sure]; best.v *= 1 + (Math.random() - 0.5) * [0.25, 0.12, 0.04][sure];
    return best;
  }
  return { type, color, goal, rogue, COLORS, onTable, fresh, targets, judge, settle, stats, startLag, lagResult, free, put, think, still, simulate };
})();
