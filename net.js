/* Online play without a sign-in: the same small interface as Claude's live room, carried over public MQTT relays.
   Each game has its own topic, and messages are encrypted with a key made from the invite code, so a relay sees only noise. */
window.WebRoom = topicOf => {
  const URLS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder(), me = [...crypto.getRandomValues(new Uint8Array(9))].map(v => (v % 36).toString(36)).join('');
  const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  const peers = new Map(), boot = Date.now();
  let ol = null, gid = '', topic = '', key = null, seq = 0, full = 0, fullKey = '', queue = Promise.resolve(), change = () => {}, fail = () => {}, ever = false, wantAt = 0, lastFull = 0, dead = false;
  // --- just enough MQTT 3.1.1
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const packet = (type, ...parts) => { let n = 0; for (const p of parts) n += p.length; const head = [type]; let l = n; do { let d = l & 127; l >>= 7; if (l) d |= 128; head.push(d); } while (l); const out = new Uint8Array(head.length + n); out.set(head); let o = head.length; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
  const links = URLS.map(url => ({ url, ws: null, up: false, buf: new Uint8Array(0), wait: 1000, sub: '' }));
  function open(L) {
    if (dead || L.ws) return; L.buf = new Uint8Array(0); L.sub = '';
    let ws; try { ws = L.ws = new WebSocket(L.url, 'mqtt'); } catch (e) { return; } ws.binaryType = 'arraybuffer';
    const giveUp = setTimeout(() => { if (!L.up && L.ws === ws) ws.close(); }, 10000);
    ws.onopen = () => ws.send(packet(0x10, str('MQTT'), [4, 2, 0, 45], str('cb' + me + Math.random().toString(36).slice(2, 8))));
    ws.onmessage = e => { if (L.ws === ws) read(L, new Uint8Array(e.data)); };
    ws.onclose = () => { clearTimeout(giveUp); if (L.ws !== ws) return; L.ws = null; L.up = false; setTimeout(() => open(L), L.wait); L.wait = Math.min(15000, L.wait * 2); };
  }
  function read(L, d) {
    const b = new Uint8Array(L.buf.length + d.length); b.set(L.buf); b.set(d, L.buf.length); let i = 0;
    for (;;) {
      let len = 0, m = 1, j = i + 1, c; if (i >= b.length) break;
      do { if (j >= b.length) { L.buf = b.slice(i); return; } c = b[j++]; len += (c & 127) * m; m *= 128; } while (c & 128);
      if (len > 65536) { L.buf = new Uint8Array(0); L.ws.close(); return; }
      if (j + len > b.length) break; const t = b[i] >> 4, p = b.subarray(j, j + len); i = j + len;
      if (t === 2 && p[1] === 0) { L.up = ever = true; L.wait = 1000; subscribe(L); }
      else if (t === 3 && p.length > 2) { const n = p[0] << 8 | p[1]; if (dec.decode(p.subarray(2, 2 + n)) === topic) heard(p.slice(2 + n)); }
      else if (t === 9) send(true);
    }
    L.buf = b.slice(i);
  }
  function subscribe(L) { if (!L.up || !topic || L.sub === topic) return; if (L.sub) L.ws.send(packet(0xa2, [0, 2], str(L.sub))); L.sub = topic; L.ws.send(packet(0x82, [0, 1], str(topic), [0])); }
  async function heard(p) {
    const k = key; let o; try { o = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: p.slice(0, 12) }, k, p.slice(12)))); } catch (e) { return; }
    if (k !== key || !o || typeof o.p !== 'string' || o.p === me || !Number.isFinite(o.q)) return;
    if (o.bye) { if (peers.delete(o.p)) change(); return; }
    let r = peers.get(o.p); const fresh = !r; if (r && o.q <= r.q) return;
    if (fresh) { if (peers.size > 8 || !('ol' in o)) return; r = { peer: o.p, kind: 'viewer' }; peers.set(o.p, r); }
    r.q = o.q; r.at = Date.now();
    if ('ol' in o) { r.f = o.q; r.presence = { ol: o.ol && typeof o.ol === 'object' ? o.ol : null }; } else if (o.f === r.f && r.presence.ol) r.presence.ol.aim = o.aim;
    if (fresh) send(true); change();
  }
  function post(o) {
    if (!key) return; const k = key, t = topic, body = enc.encode(JSON.stringify({ p: me, q: ++seq, ...o }));
    queue = queue.then(async () => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, body)); for (const L of links) if (L.up && L.ws.readyState === 1) L.ws.send(packet(0x30, str(t), iv, c)); }).catch(() => {});
    return seq;
  }
  function send(all) {
    if (!key) return; const rest = JSON.stringify(ol ? { ...ol, aim: 0 } : null);
    if (!all && ol && rest === fullKey) return post({ f: full, aim: ol.aim });
    fullKey = rest; lastFull = Date.now(); full = post({ ol });
  }
  let turn = 0;
  async function tune() { // follow whichever game this page is in
    const want = topicOf() || ''; if (want === gid) return; gid = want; const mine = ++turn; if (key) post({ bye: 1 }); await queue; if (mine !== turn) return;
    peers.clear(); key = null; topic = ''; fullKey = ''; if (!want) { change(); return; }
    const [t, kb] = await Promise.all([sha('colorball-topic:' + want), sha('colorball-key:' + want)]), k = await crypto.subtle.importKey('raw', kb, 'AES-GCM', false, ['encrypt', 'decrypt']); if (mine !== turn) return;
    topic = 'colorball1/' + [...t.slice(0, 16)].map(v => v.toString(16).padStart(2, '0')).join(''); key = k; wantAt = Date.now(); links.forEach(L => { open(L); subscribe(L); }); send(true); change();
  }
  let pings = 0;
  const beat = () => {
    if (dead) return; tune(); const now = Date.now();
    if (key && !ever && now - wantAt > 20000) { dead = true; clearInterval(timer); links.forEach(L => L.ws && L.ws.close()); return fail(); }
    if (++pings % 20 === 0) for (const L of links) if (L.up && L.ws.readyState === 1) L.ws.send(packet(0xc0));
    if (key && now - lastFull > 2500) send(true);
    let gone = false; for (const [id, r] of peers) if (now - r.at > 9000) { peers.delete(id); gone = true; } if (gone || peers.size) change();
  };
  const timer = setInterval(beat, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !dead) { links.forEach(L => { if (key) { L.wait = 1000; open(L); } }); if (key) send(true); } });
  addEventListener('pagehide', () => { if (key) post({ bye: 1 }); });
  setTimeout(beat);
  return Promise.resolve({
    peers: () => [{ peer: me, sameTab: true, kind: 'viewer', presence: { ol } }, ...peers.values()],
    presence: async p => { ol = p.ol; await tune(); send(false); },
    onPeers: (f, no) => { change = f; fail = no; }, get links() { return links.map(L => L.up); }
  });
};
