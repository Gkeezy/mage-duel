'use strict';
/* ===================== Mage Duel =====================
   Host-authoritative P2P (PeerJS / WebRTC), star topology, 2-6 players.
*/
const W = 1280, H = 720, DT = 1 / 60, WIN_ROUNDS = 5, MAX_PLAYERS = 6;
const COLORS = ['#ff4d5e', '#4da6ff', '#52e07c', '#ffc23d', '#b06bff', '#3ff0e0'];
const DARK = ['#8a1f2c', '#1f4f8a', '#1f7a3e', '#8a6410', '#552a8a', '#137a72'];
const PLATFORMS = [
  { x: 0, y: 680, w: 1280, h: 40, solid: true },
  { x: 150, y: 530, w: 230, h: 18 }, { x: 900, y: 530, w: 230, h: 18 },
  { x: 520, y: 420, w: 240, h: 18 },
  { x: 90, y: 320, w: 200, h: 18 }, { x: 990, y: 320, w: 200, h: 18 },
  { x: 540, y: 220, w: 200, h: 18 },
];
const SPAWNS = [[220, 680], [1060, 680], [265, 530], [1015, 530], [190, 320], [1090, 320]];
const PW = 26, PH = 46;

const UPG = {
  inferno: { name: 'Inferno Core', icon: '🔥', desc: '+8 spell damage' },
  orb: { name: 'Swollen Orb', icon: '🔮', desc: 'Spells 40% bigger and +3 damage' },
  twin: { name: 'Twin Cast', icon: '✨', desc: '+1 projectile per cast' },
  rebound: { name: 'Rebound Rune', icon: '↩️', desc: 'Spells bounce off walls +2 times' },
  seeker: { name: 'Seeker Sigil', icon: '🎯', desc: 'Spells home in on the nearest foe' },
  quick: { name: 'Quickened Hands', icon: '⚡', desc: 'Cast 20% faster, mana recharges 25% faster' },
  well: { name: 'Deep Well', icon: '💧', desc: '+2 max mana charges' },
  stone: { name: 'Stoneskin', icon: '🪨', desc: '+40 max HP' },
  vamp: { name: 'Vampiric Pact', icon: '🩸', desc: 'Heal 25% of spell damage you deal' },
  feather: { name: 'Feather Boots', icon: '🪶', desc: '+1 extra air jump' },
  phase: { name: 'Phase Step', icon: '🌀', desc: 'Blink cooldown -35%, +30% blink distance' },
  ember: { name: 'Ember Curse', icon: '♨️', desc: 'Hits burn for 12 damage over 3s' },
  chain: { name: 'Chain Lightning', icon: '🌩️', desc: 'Hits arc to +1 nearby foe for 50% damage' },
  swift: { name: 'Swift Bolt', icon: '💨', desc: 'Spells fly 35% faster' },
  fleet: { name: 'Fleetfoot', icon: '👟', desc: '+15% move speed' },
  glass: { name: 'Glass Cannon', icon: '💥', desc: '+60% damage, but -30% max HP' },
  force: { name: 'Force Palm', icon: '🖐️', desc: 'Spells knock foes back twice as hard' },
  lance: { name: 'Arcane Lance', icon: '🗡️', desc: 'Spells pierce through +1 mage' },
  frost: { name: 'Frostbite', icon: '❄️', desc: 'Hits slow foes by 35% for 1.5s' },
  troll: { name: 'Troll Blood', icon: '💚', desc: 'Regenerate 3 HP per second' },
};
const UPG_KEYS = Object.keys(UPG);

function calcStats(owned) {
  const c = {}; for (const k of owned) c[k] = (c[k] || 0) + 1;
  const n = k => c[k] || 0;
  return {
    dmg: (20 + 8 * n('inferno') + 3 * n('orb')) * Math.pow(1.6, n('glass')),
    r: 8 * Math.pow(1.4, n('orb')), count: 1 + n('twin'), bounces: 2 * n('rebound'), homing: 2.8 * n('seeker'),
    castCd: 0.3 * Math.pow(0.8, n('quick')), reload: 0.9 * Math.pow(0.75, n('quick')), charges: 3 + 2 * n('well'),
    maxHp: Math.round((100 + 40 * n('stone')) * Math.pow(0.7, n('glass'))), life: 0.25 * n('vamp'),
    airJumps: 1 + n('feather'), blinkCd: 3 * Math.pow(0.65, n('phase')), blinkDist: 170 * Math.pow(1.3, n('phase')),
    burn: 12 * n('ember'), chain: n('chain'), speed: 880 * Math.pow(1.35, n('swift')), move: 330 * Math.pow(1.15, n('fleet')),
    knock: 260 * Math.pow(2, n('force')), pierce: n('lance'), slow: Math.min(0.7, 0.35 * n('frost')), regen: 3 * n('troll'),
  };
}

/* ---------- utils ---------- */
const $ = id => document.getElementById(id);
const now = () => performance.now();
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);
function lerpAng(a, b, t) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function randCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
const PARAMS = new URLSearchParams(location.search);
const DEBUG = PARAMS.has('debug');
const LOCAL_NET = PARAMS.get('net') === 'local';

/* ---------- local loopback transport (testing: ?net=local) ---------- */
class Em { constructor() { this._h = {}; } on(e, f) { (this._h[e] = this._h[e] || []).push(f); return this; } emit(e, ...a) { (this._h[e] || []).slice().forEach(f => f(...a)); } }
class FakeConn extends Em {
  constructor(peerObj, other) { super(); this.p = peerObj; this.peer = other; this.open = false; }
  send(d) { if (this.open) this.p.bc.postMessage({ to: this.peer, from: this.p.id, type: 'data', d }); }
  close() { if (!this.open) return; this.open = false; this.p.bc.postMessage({ to: this.peer, from: this.p.id, type: 'close' }); delete this.p.conns[this.peer]; this.emit('close'); }
}
class FakePeer extends Em {
  constructor(id) {
    super(); this.id = id || ('lp-' + Math.random().toString(36).slice(2, 9)); this.conns = {};
    this.bc = new BroadcastChannel('mage-duel-local');
    this.bc.onmessage = ev => {
      const m = ev.data; if (m.to !== this.id) return;
      if (m.type === 'connect') { const c = new FakeConn(this, m.from); this.conns[m.from] = c; this.emit('connection', c); c.open = true; this.bc.postMessage({ to: m.from, from: this.id, type: 'accept' }); setTimeout(() => c.emit('open'), 0); }
      else if (m.type === 'accept') { const c = this.conns[m.from]; if (c) { c.open = true; c.emit('open'); } }
      else if (m.type === 'data') { const c = this.conns[m.from]; if (c) c.emit('data', m.d); }
      else if (m.type === 'close') { const c = this.conns[m.from]; if (c) { c.open = false; delete this.conns[m.from]; c.emit('close'); } }
    };
    setTimeout(() => this.emit('open', this.id), 10);
  }
  connect(target) { const c = new FakeConn(this, target); this.conns[target] = c; this.bc.postMessage({ to: target, from: this.id, type: 'connect' }); setTimeout(() => { if (!c.open) this.emit('error', { type: 'peer-unavailable' }); }, 1500); return c; }
  destroy() { Object.values(this.conns).forEach(c => c.close()); this.bc.close(); }
  reconnect() { }
}
const PEER_OPTS = {
  debug: 1,
  config: { iceServers: [
    { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ] },
};
function makePeer(id) { if (LOCAL_NET) return new FakePeer(id); return id ? new Peer(id, PEER_OPTS) : new Peer(PEER_OPTS); }

/* ---------- global state ---------- */
let role = null;          // 'host' | 'guest'
let myId = null;
let roomCode = null;
let peer = null;
let hostConn = null;      // guest -> host
const guests = new Map(); // host: pid -> {conn, rtt, off, samples}
let clockOff = 0;         // guest: hostTime = now() + clockOff
const hostNow = () => role === 'host' ? now() : now() + clockOff;
let leaving = false;

/* ---------- host game state ---------- */
const G = {
  phase: 'lobby', phaseEnd: 0, round: 0, players: new Map(), order: [], projs: [], events: [], pid: 0,
  roundWinner: null, matchWinner: null, draft: null, metaVer: 1, msg: '', lastRace: null, nextGuest: 1,
};
function newPlayer(id, name, ci) {
  return { id, name, ci, wins: 0, owned: [], st: calcStats([]), x: 0, y: 0, vx: 0, vy: 0, aim: 0, hp: 100, alive: false,
    onGround: false, airJ: 0, charges: 3, castT: 0, sinceCast: 9, reloadAcc: 0, blinkT: 0, burnT: 0, burnDps: 0, burnBy: null,
    slowT: 0, slowAmt: 0, lastJs: 0, lastBs: 0, inp: blankInput(), cursor: null, face: 1 };
}
function blankInput() { return { l: 0, r: 0, d: 0, j: 0, js: 0, bs: 0, f: 0, ax: W / 2, ay: H / 2 }; }
function freeColor() { const used = new Set([...G.players.values()].map(p => p.ci)); for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i; return 0; }
function metaChanged() { G.metaVer++; }

/* ---------- local input ---------- */
const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false };
const localInp = blankInput();
const cv = $('cv'), ctx = cv.getContext('2d');
function resize() { const s = Math.min(innerWidth / W, innerHeight / H); cv.style.width = (W * s) + 'px'; cv.style.height = (H * s) + 'px'; }
addEventListener('resize', resize); resize();
function toLogical(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
addEventListener('keydown', e => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  const k = e.code;
  if (!keys[k]) { if (k === 'KeyW' || k === 'Space' || k === 'ArrowUp') localInp.js++; if (k === 'ShiftLeft' || k === 'ShiftRight') localInp.bs++; }
  keys[k] = true;
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(k)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; });
cv.addEventListener('mousemove', e => { const p = toLogical(e); mouse.x = p.x; mouse.y = p.y; });
cv.addEventListener('mousedown', e => { const p = toLogical(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true; onCanvasClick(p.x, p.y); });
addEventListener('mouseup', () => { mouse.down = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
function readLocalInput() {
  localInp.l = (keys.KeyA || keys.ArrowLeft) ? 1 : 0; localInp.r = (keys.KeyD || keys.ArrowRight) ? 1 : 0;
  localInp.d = (keys.KeyS || keys.ArrowDown) ? 1 : 0; localInp.j = (keys.KeyW || keys.Space || keys.ArrowUp) ? 1 : 0;
  localInp.f = mouse.down ? 1 : 0; localInp.ax = Math.round(mouse.x); localInp.ay = Math.round(mouse.y);
  return localInp;
}

/* ===================== HOST SIMULATION ===================== */
function emit(ev) { G.events.push(ev); }
function aliveList() { return [...G.players.values()].filter(p => p.alive); }
function startMatch() {
  for (const p of G.players.values()) { p.wins = 0; p.owned = []; p.st = calcStats([]); }
  G.round = 0; G.matchWinner = null; G.lastRace = null; startRound();
}
function startRound() {
  G.round++; G.projs = []; G.roundWinner = null; G.draft = null;
  const list = G.order.map(id => G.players.get(id)).filter(Boolean);
  const spawnIdx = shuffle([0, 1, 2, 3, 4, 5]);
  list.forEach((p, i) => {
    const s = SPAWNS[spawnIdx[i % 6]];
    p.st = calcStats(p.owned);
    Object.assign(p, { x: s[0], y: s[1], vx: 0, vy: 0, hp: p.st.maxHp, alive: true, charges: p.st.charges, castT: 0, sinceCast: 9,
      reloadAcc: 0, blinkT: 0, burnT: 0, slowT: 0, airJ: p.st.airJumps, onGround: true, face: s[0] < W / 2 ? 1 : -1 });
    p.aim = p.face > 0 ? 0 : Math.PI;
  });
  G.phase = 'countdown'; G.phaseEnd = now() + 2500; metaChanged();
}
function damage(p, amt, by, isHit) {
  if (!p.alive || amt <= 0) return;
  p.hp -= amt;
  if (p.hp <= 0) {
    p.hp = 0; p.alive = false;
    emit({ k: 'death', x: p.x, y: p.y - PH / 2, c: p.ci });
    const killer = G.players.get(by);
    emit({ k: 'feed', t: (killer && killer !== p ? killer.name + ' ✦ ' : '') + p.name + ' was vanquished' });
  }
}
function rectHitCircle(rx, ry, rw, rh, cx, cy, r) { const nx = clamp(cx, rx, rx + rw), ny = clamp(cy, ry, ry + rh); const dx = cx - nx, dy = cy - ny; return dx * dx + dy * dy < r * r; }
function projHitsWorld(pr) { for (const pl of PLATFORMS) if (rectHitCircle(pl.x, pl.y, pl.w, pl.h, pr.x, pr.y, pr.r)) return true; return false; }
function castSpell(p) {
  const st = p.st, n = st.count, spread = 0.12;
  const ox = p.x + Math.cos(p.aim) * 24, oy = p.y - 30 + Math.sin(p.aim) * 24;
  for (let i = 0; i < n; i++) {
    const a = p.aim + (i - (n - 1) / 2) * spread;
    G.projs.push({ id: ++G.pid, o: p.id, c: p.ci, x: ox, y: oy, vx: Math.cos(a) * st.speed, vy: Math.sin(a) * st.speed, r: st.r, dmg: st.dmg,
      b: st.bounces, h: st.homing, life: 2.2, pierce: st.pierce, hit: [], burn: st.burn, chain: st.chain, slow: st.slow, knock: st.knock, ls: st.life });
  }
  p.charges--; p.castT = st.castCd; p.sinceCast = 0; p.reloadAcc = 0;
  emit({ k: 'cast', x: ox, y: oy, c: p.ci });
}
function projHitPlayer(pr, p) {
  const owner = G.players.get(pr.o);
  damage(p, pr.dmg, pr.o, true);
  if (owner && owner.alive && pr.ls) owner.hp = Math.min(owner.st.maxHp, owner.hp + pr.dmg * pr.ls);
  const sp = Math.hypot(pr.vx, pr.vy) || 1;
  p.vx += pr.vx / sp * pr.knock; p.vy += pr.vy / sp * pr.knock * 0.6 - 140; p.onGround = false;
  if (pr.burn) { p.burnT = 3; p.burnDps = Math.max(p.burnDps * (p.burnT > 0 ? 1 : 0), pr.burn / 3); p.burnBy = pr.o; }
  if (pr.slow) { p.slowT = 1.5; p.slowAmt = Math.max(p.slowAmt, pr.slow); }
  emit({ k: 'hit', x: pr.x, y: pr.y, c: pr.c, d: Math.round(pr.dmg) });
  if (pr.chain) {
    const targets = aliveList().filter(q => q !== p && q.id !== pr.o).map(q => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) }))
      .filter(o => o.d < 300).sort((a, b) => a.d - b.d).slice(0, pr.chain);
    let from = p;
    for (const t of targets) { emit({ k: 'zap', x1: from.x, y1: from.y - 25, x2: t.q.x, y2: t.q.y - 25 }); damage(t.q, pr.dmg * 0.5, pr.o, true); from = t.q; }
  }
  if (pr.pierce > 0) { pr.pierce--; pr.hit.push(p.id); return false; }
  return true;
}
function simStep(dt) {
  const GRAV = 2200;
  const frozen = G.phase !== 'play' && G.phase !== 'roundEnd';
  for (const p of G.players.values()) {
    if (!p.alive) continue;
    const st = p.st, inp = p.inp;
    p.aim = Math.atan2(inp.ay - (p.y - 30), inp.ax - p.x);
    if (frozen) { p.lastJs = inp.js; p.lastBs = inp.bs; continue; }
    p.castT = Math.max(0, p.castT - dt); p.blinkT = Math.max(0, p.blinkT - dt); p.sinceCast += dt;
    if (p.charges < st.charges && p.sinceCast > 0.35) { p.reloadAcc += dt; if (p.reloadAcc >= st.reload) { p.reloadAcc = 0; p.charges++; } }
    if (p.slowT > 0) { p.slowT -= dt; if (p.slowT <= 0) p.slowAmt = 0; }
    if (p.burnT > 0) { p.burnT -= dt; damage(p, p.burnDps * dt, p.burnBy, false); if (!p.alive) continue; if (p.burnT <= 0) p.burnDps = 0; }
    if (st.regen) p.hp = Math.min(st.maxHp, p.hp + st.regen * dt);
    const sp = st.move * (p.slowT > 0 ? 1 - p.slowAmt : 1);
    const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    if (dir) p.face = dir;
    p.vx = approach(p.vx, dir * sp, (p.onGround ? 4200 : 2400) * dt);
    if (inp.js !== p.lastJs) {
      p.lastJs = inp.js;
      if (p.onGround) { p.vy = -820; p.onGround = false; emit({ k: 'puff', x: p.x, y: p.y }); }
      else if (p.airJ > 0) { p.airJ--; p.vy = -760; emit({ k: 'puff', x: p.x, y: p.y }); }
    }
    if (inp.bs !== p.lastBs) {
      p.lastBs = inp.bs;
      if (p.blinkT <= 0) {
        const x0 = p.x, y0 = p.y;
        p.x = clamp(p.x + Math.cos(p.aim) * st.blinkDist, PW / 2, W - PW / 2);
        p.y = clamp(p.y + Math.sin(p.aim) * st.blinkDist, PH + 4, 680);
        p.vy = Math.min(p.vy, 0) * 0.3; p.blinkT = st.blinkCd; p.onGround = false;
        emit({ k: 'blink', x1: x0, y1: y0 - PH / 2, x2: p.x, y2: p.y - PH / 2, c: p.ci });
      }
    }
    if (!inp.j && p.vy < -250) p.vy += GRAV * 1.3 * dt;
    p.vy = Math.min(p.vy + GRAV * dt, 1500);
    p.x += p.vx * dt;
    if (p.x < PW / 2) { p.x = PW / 2; p.vx = 0; } if (p.x > W - PW / 2) { p.x = W - PW / 2; p.vx = 0; }
    const prevY = p.y; p.y += p.vy * dt; p.onGround = false;
    if (p.vy >= 0) for (const pl of PLATFORMS) {
      if (p.x + PW / 2 - 4 > pl.x && p.x - PW / 2 + 4 < pl.x + pl.w && prevY <= pl.y + 0.5 && p.y >= pl.y && (pl.solid || !inp.d)) {
        p.y = pl.y; p.vy = 0; p.onGround = true; p.airJ = st.airJumps; break;
      }
    }
    if (p.y > 680) { p.y = 680; p.vy = 0; p.onGround = true; }
    if (p.y < PH + 2) { p.y = PH + 2; if (p.vy < 0) p.vy = 0; }
    if (G.phase === 'play' && inp.f && p.castT <= 0 && p.charges > 0) castSpell(p);
  }
  // projectiles
  const alive = aliveList();
  for (const pr of G.projs) {
    pr.life -= dt;
    if (pr.h) {
      let best = null, bd = 1e9;
      for (const q of alive) { if (q.id === pr.o || pr.hit.includes(q.id)) continue; const d = Math.hypot(q.x - pr.x, q.y - 25 - pr.y); if (d < bd) { bd = d; best = q; } }
      if (best) {
        const cur = Math.atan2(pr.vy, pr.vx), want = Math.atan2(best.y - 25 - pr.y, best.x - pr.x), sp = Math.hypot(pr.vx, pr.vy);
        const a = lerpAng(cur, want, Math.min(1, pr.h * dt));
        pr.vx = Math.cos(a) * sp; pr.vy = Math.sin(a) * sp;
      }
    }
    pr.x += pr.vx * dt;
    if (projHitsWorld(pr) || pr.x < pr.r || pr.x > W - pr.r) { if (pr.b > 0) { pr.b--; pr.x -= pr.vx * dt; pr.vx *= -1; emit({ k: 'spark', x: pr.x, y: pr.y, c: pr.c }); } else { pr.life = -1; emit({ k: 'fizz', x: pr.x, y: pr.y, c: pr.c }); continue; } }
    pr.y += pr.vy * dt;
    if (projHitsWorld(pr) || pr.y < pr.r) { if (pr.b > 0) { pr.b--; pr.y -= pr.vy * dt; pr.vy *= -1; emit({ k: 'spark', x: pr.x, y: pr.y, c: pr.c }); } else { pr.life = -1; emit({ k: 'fizz', x: pr.x, y: pr.y, c: pr.c }); continue; } }
    if (G.phase !== 'play' && G.phase !== 'roundEnd') continue;
    for (const p of alive) {
      if (!p.alive || p.id === pr.o || pr.hit.includes(p.id)) continue;
      if (rectHitCircle(p.x - PW / 2, p.y - PH, PW, PH, pr.x, pr.y, pr.r)) { if (projHitPlayer(pr, p)) { pr.life = -1; break; } }
    }
  }
  G.projs = G.projs.filter(p => p.life > 0);
}
function hostTick(dt) {
  for (const p of G.players.values()) if (p.id === myId) p.inp = Object.assign({}, readLocalInput());
  const t = now();
  if (G.phase === 'countdown' || G.phase === 'play' || G.phase === 'roundEnd') simStep(dt);
  if (G.phase === 'countdown' && t >= G.phaseEnd) { G.phase = 'play'; metaChanged(); }
  else if (G.phase === 'play') {
    const n = G.players.size, al = aliveList();
    if (n < 2 || al.length <= 1) {
      const w = al.length === 1 ? al[0] : null;
      G.roundWinner = w ? w.id : null; if (w) w.wins++;
      G.phase = 'roundEnd'; G.phaseEnd = t + 2600; metaChanged();
      emit({ k: 'feed', t: w ? w.name + ' wins round ' + G.round + '!' : 'Round ' + G.round + ' is a draw!' });
    }
  } else if (G.phase === 'roundEnd' && t >= G.phaseEnd) {
    const champ = [...G.players.values()].find(p => p.wins >= WIN_ROUNDS);
    if (champ) { G.matchWinner = champ.id; G.phase = 'over'; G.phaseEnd = t + 8000; G.projs = []; metaChanged(); }
    else if (G.players.size < 2) toLobby('Not enough players left to continue.');
    else startDraft();
  } else if (G.phase === 'draft') draftTick();
  else if (G.phase === 'over' && t >= G.phaseEnd) toLobby('');
  if (G.phase === 'draft' || G.phase === 'lobby') { const me = G.players.get(myId); if (me) me.cursor = [Math.round(mouse.x), Math.round(mouse.y)]; }
}
function toLobby(msg) {
  G.phase = 'lobby'; G.projs = []; G.draft = null; G.msg = msg || '';
  for (const p of G.players.values()) { p.alive = false; p.wins = 0; p.owned = []; p.st = calcStats([]); }
  metaChanged();
}

/* ===================== DRAFT (host) =====================
 Cards shown = players + 3. Players grouped by round wins, lowest first.
 Single-player group -> that player picks. Tied group -> 3s countdown then click race; fastest takes that card,
 remaining tied players race again for the next card (last one left just picks).
 The first taker of the lowest group then bans 1 card.  */
function startDraft() {
  const ids = G.order.filter(id => G.players.has(id));
  const keysArr = shuffle(UPG_KEYS.slice()).slice(0, ids.length + 3);
  const winsSet = [...new Set(ids.map(id => G.players.get(id).wins))].sort((a, b) => a - b);
  const groups = winsSet.map(w => ids.filter(id => G.players.get(id).wins === w));
  G.draft = { cards: keysArr.map(k => ({ k, st: 'open', by: null })), groups, gi: 0, banPending: null, banDone: false, step: null, clicks: [], resolveAt: 0, log: [] };
  G.lastRace = null; G.phase = 'draft'; G.projs = []; metaChanged();
  advanceDraft();
}
function setStep(step) {
  const D = G.draft; const t = now();
  step.deadline = t + (step.type === 'race' ? 3000 + 15000 : 20000);
  D.step = step; D.clicks = []; D.resolveAt = 0; metaChanged();
}
function advanceDraft() {
  const D = G.draft;
  for (;;) {
    if (D.banPending) {
      if (G.players.has(D.banPending) && D.cards.some(c => c.st === 'open')) { setStep({ type: 'ban', players: [D.banPending] }); return; }
      D.banPending = null;
    }
    if (D.gi >= D.groups.length || !D.cards.some(c => c.st === 'open')) { endDraft(); return; }
    const g = D.groups[D.gi] = D.groups[D.gi].filter(id => G.players.has(id));
    if (g.length === 0) { D.gi++; continue; }
    if (g.length === 1) setStep({ type: 'pick', players: [g[0]] });
    else setStep({ type: 'race', players: g.slice(), goAt: now() + 3000 });
    return;
  }
}
function endDraft() { G.draft.step = null; startRound(); }
function draftTake(pid, idx, ms) {
  const D = G.draft, c = D.cards[idx], p = G.players.get(pid);
  c.st = 'picked'; c.by = pid; p.owned.push(c.k); p.st = calcStats(p.owned);
  D.log.push(p.name + ' took ' + UPG[c.k].name + (ms != null ? ' (' + ms + ' ms)' : ''));
  if (ms != null) G.lastRace = { pid, ms, k: c.k };
  const g = D.groups[D.gi]; const i = g.indexOf(pid); if (i >= 0) g.splice(i, 1);
  if (D.gi === 0 && !D.banDone) { D.banPending = pid; D.banDone = true; }
  advanceDraft();
}
function draftBan(pid, idx) {
  const D = G.draft, c = D.cards[idx], p = G.players.get(pid);
  c.st = 'banned'; c.by = pid; D.banPending = null; D.log.push(p.name + ' banned ' + UPG[c.k].name);
  advanceDraft();
}
function onDraftClick(pid, idx, ht) {
  const D = G.draft; if (G.phase !== 'draft' || !D || !D.step) return;
  const s = D.step, c = D.cards[idx];
  if (!c || c.st !== 'open' || !s.players.includes(pid)) return;
  if (s.type === 'pick') draftTake(pid, idx, null);
  else if (s.type === 'ban') draftBan(pid, idx);
  else if (s.type === 'race') {
    if (ht < s.goAt - 10) return; // clicks during the countdown are ignored
    if (D.clicks.some(k => k.pid === pid)) return;
    D.clicks.push({ pid, idx, t: Math.max(ht, s.goAt) });
    if (!D.resolveAt) D.resolveAt = now() + 160; // short window so latency-compensated clicks can arrive
  }
}
function draftTick() {
  const D = G.draft; if (!D || !D.step) return;
  const s = D.step, t = now();
  if (s.type === 'race' && D.resolveAt && t >= D.resolveAt) {
    const cl = D.clicks.filter(k => G.players.has(k.pid) && D.cards[k.idx].st === 'open').sort((a, b) => a.t - b.t);
    if (cl.length) { const w = cl[0]; draftTake(w.pid, w.idx, Math.round(w.t - s.goAt)); return; }
    D.clicks = []; D.resolveAt = 0;
  }
  if (t >= s.deadline) { // AFK fallback: random choice
    const open = D.cards.map((c, i) => c.st === 'open' ? i : -1).filter(i => i >= 0);
    const pl = s.players.filter(id => G.players.has(id));
    if (!open.length || !pl.length) { advanceDraft(); return; }
    const idx = open[Math.floor(Math.random() * open.length)], pid = pl[Math.floor(Math.random() * pl.length)];
    if (s.type === 'ban') draftBan(pid, idx); else draftTake(pid, idx, null);
  }
}

/* ===================== SNAPSHOTS ===================== */
function buildMeta() {
  return {
    v: G.metaVer, phase: G.phase, round: G.round, roundWinner: G.roundWinner, matchWinner: G.matchWinner, msg: G.msg, code: roomCode,
    players: G.order.map(id => G.players.get(id)).filter(Boolean).map(p => ({ id: p.id, name: p.name, ci: p.ci, wins: p.wins, owned: p.owned })),
  };
}
function buildSnap(includeEvents) {
  const s = {
    t: 's', ph: G.phase, pe: Math.max(0, G.phaseEnd - now()), v: G.metaVer,
    P: [...G.players.values()].map(p => [p.id, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.aim * 100) / 100, Math.round(p.hp), p.st.maxHp,
      p.alive ? 1 : 0, p.charges, p.st.charges, Math.round(p.blinkT / p.st.blinkCd * 100) / 100, p.burnT > 0 ? 1 : 0, p.slowT > 0 ? 1 : 0, Math.round(p.vx), p.face]),
    R: G.projs.map(r => [r.id, Math.round(r.x), Math.round(r.y), Math.round(r.r * 10) / 10, r.c]),
  };
  if (includeEvents) { s.E = G.events; G.events = []; }
  if (G.phase === 'draft' && G.draft) {
    const D = G.draft;
    s.D = { cards: D.cards.map(c => [c.k, c.st, c.by]), step: D.step ? { type: D.step.type, players: D.step.players, goAt: D.step.goAt || 0, deadline: D.step.deadline } : null,
      log: D.log.slice(-4), race: G.lastRace };
  }
  if (G.phase === 'draft' || G.phase === 'lobby') { s.C = {}; for (const p of G.players.values()) if (p.cursor) s.C[p.id] = p.cursor; }
  return s;
}
let lastMetaSent = 0, snapCount = 0;
function broadcast() {
  const snap = buildSnap(true); snapCount++;
  if (G.metaVer !== lastMetaSent || snapCount % 30 === 0) { snap.M = buildMeta(); lastMetaSent = G.metaVer; }
  hostView.push(snap);
  for (const g of guests.values()) if (g.ready && g.conn.open) { try { g.conn.send(snap); } catch (e) { } }
}
const hostView = { latest: null, push(s) { this.latest = s; if (s.E) handleEvents(s.E); if (s.M) applyMeta(s.M); } };

/* ===================== HOST NETWORKING ===================== */
function hostCreate(name) {
  role = 'host'; myId = 'h'; roomCode = randCode();
  G.players.clear(); G.order = []; G.players.set('h', newPlayer('h', name, 0)); G.order.push('h');
  peer = makePeer('mageduel-' + roomCode);
  peer.on('open', () => { showLobby(); metaChanged(); });
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { try { peer.destroy(); } catch (_) { } hostCreate(name); return; }
    console.warn('peer error', e.type, e);
    if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') $('lobErr').textContent = 'Connection to matchmaking server lost; retrying...';
  });
  peer.on('disconnected', () => { if (!leaving) setTimeout(() => { try { peer.reconnect(); } catch (_) { } }, 1000); });
  peer.on('connection', conn => {
    conn.on('open', () => {
      if (G.players.size >= MAX_PLAYERS) { conn.send({ t: 'reject', why: 'Room is full (6 mages max).' }); setTimeout(() => conn.close(), 300); return; }
      if (G.phase !== 'lobby') { conn.send({ t: 'reject', why: 'A match is already in progress. Ask the host to finish it, then rejoin.' }); setTimeout(() => conn.close(), 300); return; }
      const pid = 'g' + (G.nextGuest++);
      const g = { conn, pid, rtt: 100, off: 0, samples: [], ready: false, seen: now() };
      guests.set(pid, g);
      conn.on('data', d => onGuestMsg(g, d));
      conn.on('close', () => onGuestLeave(pid));
      conn.on('error', () => onGuestLeave(pid));
    });
  });
}
function cleanName(n, fallback) { n = String(n || '').replace(/[<>]/g, '').trim().slice(0, 14); return n || fallback; }
function onGuestMsg(g, d) {
  if (!d || typeof d !== 'object') return;
  g.seen = now();
  const p = G.players.get(g.pid);
  switch (d.t) {
    case 'hello': {
      if (p) return;
      const np = newPlayer(g.pid, cleanName(d.name, 'Mage ' + (G.players.size + 1)), freeColor());
      G.players.set(g.pid, np); G.order.push(g.pid); g.ready = true;
      g.conn.send({ t: 'welcome', id: g.pid, code: roomCode }); G.msg = ''; metaChanged();
      emit({ k: 'feed', t: np.name + ' joined' });
      break;
    }
    case 'in': if (p && d.i) { const i = d.i; p.inp = { l: i.l ? 1 : 0, r: i.r ? 1 : 0, d: i.d ? 1 : 0, j: i.j ? 1 : 0, js: i.js | 0, bs: i.bs | 0, f: i.f ? 1 : 0, ax: +i.ax || 0, ay: +i.ay || 0 }; } break;
    case 'cur': if (p) p.cursor = [clamp(+d.x || 0, 0, W), clamp(+d.y || 0, 0, H)]; break;
    case 'card': if (p) onDraftClick(g.pid, d.idx | 0, (+d.gt || 0) + g.off); break;
    case 'name': if (p) { p.name = cleanName(d.name, p.name); metaChanged(); } break;
    case 'pong': {
      const t = now(), rtt = t - d.h; if (rtt < 0 || rtt > 5000) return;
      g.samples.push({ rtt, off: d.h + rtt / 2 - d.g }); if (g.samples.length > 10) g.samples.shift();
      const best = g.samples.reduce((a, b) => a.rtt < b.rtt ? a : b);
      g.rtt = rtt; g.off = best.off;
      g.conn.send({ t: 'clk', off: -best.off, rtt: Math.round(rtt) }); // guest: hostTime = guestNow + (-(-off))
      break;
    }
  }
}
function onGuestLeave(pid) {
  if (!guests.has(pid)) return;
  guests.delete(pid);
  const p = G.players.get(pid);
  if (!p) return;
  G.players.delete(pid); G.order = G.order.filter(id => id !== pid);
  emit({ k: 'feed', t: p.name + ' left the game' });
  if (G.phase !== 'lobby' && G.players.size < 2) toLobby(p.name + ' left — not enough players to continue.');
  else if (G.phase === 'draft' && G.draft) {
    const D = G.draft;
    if (D.step && D.step.players.includes(pid)) { D.step.players = D.step.players.filter(x => x !== pid); if (D.banPending === pid) D.banPending = null; advanceDraft(); }
  }
  metaChanged();
}
function hostPing() {
  for (const [pid, g] of [...guests]) if (now() - g.seen > 8000) { try { g.conn.close(); } catch (e) { } onGuestLeave(pid); }
  for (const g of guests.values()) if (g.conn.open) { try { g.conn.send({ t: 'ping', h: now() }); } catch (e) { } } }

/* ===================== GUEST NETWORKING ===================== */
let snapBuf = [], guestMeta = null, joinTimer = 0, lastCurSent = 0;
function guestJoin(code, name) {
  role = 'guest'; roomCode = code.toUpperCase();
  $('landErr').textContent = 'Connecting to room ' + roomCode + '...';
  peer = makePeer(null);
  joinTimer = setTimeout(() => fail('Could not reach room ' + roomCode, 'The host may have closed the game, or a firewall is blocking the peer-to-peer connection.'), 15000);
  peer.on('open', () => {
    hostConn = peer.connect('mageduel-' + roomCode, { reliable: true });
    hostConn.on('open', () => { hostConn.send({ t: 'hello', name }); });
    hostConn.on('data', onHostMsg);
    hostConn.on('close', () => { if (!leaving) fail('Host disconnected', 'The host left or the connection dropped.'); });
    hostConn.on('error', () => { if (!leaving) fail('Connection error', 'Lost connection to the host.'); });
  });
  peer.on('error', e => {
    console.warn('peer error', e.type);
    if (e.type === 'peer-unavailable') fail('Room not found', 'No game with code ' + roomCode + ' is running. Check the code or ask the host for a fresh link.');
    else if (!myId && (e.type === 'network' || e.type === 'server-error' || e.type === 'browser-incompatible')) fail('Connection failed', 'Could not reach the matchmaking server (' + e.type + ').');
  });
  peer.on('disconnected', () => { if (!leaving) setTimeout(() => { try { peer.reconnect(); } catch (_) { } }, 1000); });
}
function onHostMsg(d) {
  if (!d || typeof d !== 'object') return;
  switch (d.t) {
    case 'welcome': clearTimeout(joinTimer); myId = d.id; $('landErr').textContent = ''; showLobby(); break;
    case 'reject': clearTimeout(joinTimer); leaving = true; fail('Could not join', d.why); break;
    case 'ping': hostConn.send({ t: 'pong', h: d.h, g: now() }); break;
    case 'clk': clockOff = -d.off; myRtt = d.rtt; break;
    case 's':
      if (d.M) applyMeta(d.M);
      if (d.E) handleEvents(d.E);
      lastHostMsg = now(); snapBuf.push({ rt: now(), s: d }); if (snapBuf.length > 30) snapBuf.shift();
      break;
  }
}
let myRtt = 0, lastHostMsg = 0;
function guestSend() {
  if (!hostConn || !hostConn.open || !myId) return;
  const i = readLocalInput();
  hostConn.send({ t: 'in', i });
  const ph = guestMeta && guestMeta.phase;
  if ((ph === 'draft' || ph === 'lobby') && now() - lastCurSent > 30) { lastCurSent = now(); hostConn.send({ t: 'cur', x: Math.round(mouse.x), y: Math.round(mouse.y) }); }
}
const INTERP_DELAY = 90;
function interpView() {
  if (!snapBuf.length) return null;
  const rt = now() - INTERP_DELAY;
  let a = snapBuf[0], b = null;
  for (let i = snapBuf.length - 1; i >= 0; i--) { if (snapBuf[i].rt <= rt) { a = snapBuf[i]; b = snapBuf[i + 1] || null; break; } }
  if (!b) return snapBuf[snapBuf.length - 1].s;
  const t = clamp((rt - a.rt) / Math.max(1, b.rt - a.rt), 0, 1), A = a.s, B = b.s;
  const pa = new Map(A.P.map(p => [p[0], p]));
  const P = B.P.map(p => { const q = pa.get(p[0]); if (!q || q[6] !== p[6]) return p; const o = p.slice(); o[1] = lerp(q[1], p[1], t); o[2] = lerp(q[2], p[2], t); o[3] = lerpAng(q[3], p[3], t); return o; });
  const ra = new Map(A.R.map(r => [r[0], r]));
  const R = B.R.map(r => { const q = ra.get(r[0]); if (!q) return r; const o = r.slice(); o[1] = lerp(q[1], r[1], t); o[2] = lerp(q[2], r[2], t); return o; });
  let C = B.C;
  if (A.C && B.C) { C = {}; for (const id in B.C) { const q = A.C[id], c = B.C[id]; C[id] = q ? [lerp(q[0], c[0], t), lerp(q[1], c[1], t)] : c; } }
  return Object.assign({}, B, { P, R, C });
}

/* ===================== UI / FLOW ===================== */
let meta = null;
function applyMeta(m) {
  const prev = meta; meta = m; if (role === 'guest') guestMeta = m;
  if (m.phase === 'lobby') { showLobby(); renderLobby(); } else hideScreens();
  if (prev && prev.phase === 'lobby' && m.phase !== 'lobby') { /* match started */ }
}
function hideScreens() { for (const s of ['landing', 'lobby', 'msg']) $(s).classList.remove('on'); }
function showLobby() {
  if ($('msg').classList.contains('on')) return;
  $('landing').classList.remove('on'); $('lobby').classList.add('on');
  const link = location.origin + location.pathname + '?room=' + roomCode + (LOCAL_NET ? '&net=local' : '');
  $('lobCode').textContent = roomCode; $('lobLink').value = link;
  if (!$('lobName').value) $('lobName').value = localStorage.getItem('md-name') || '';
  if (meta) renderLobby();
}
function renderLobby() {
  if (!meta) return;
  const ul = $('lobList'); ul.innerHTML = '';
  for (const p of meta.players) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="dot" style="background:' + COLORS[p.ci] + '"></span><b></b><span class="small">' + (p.id === 'h' ? 'host' : '') + (p.id === myId ? ' (you)' : '') + '</span>';
    li.querySelector('b').textContent = p.name; ul.appendChild(li);
  }
  const isHost = role === 'host';
  $('startBtn').style.display = isHost ? '' : 'none';
  $('startBtn').disabled = meta.players.length < 2;
  $('lobStatus').textContent = isHost ? (meta.players.length < 2 ? 'Waiting for at least one friend to join...' : meta.players.length + ' mages ready. Start when everyone is in!') : 'Waiting for the host to start...';
  $('lobErr').textContent = meta.msg || '';
}
function fail(title, text) {
  clearTimeout(joinTimer);
  $('msgTitle').textContent = title; $('msgText').textContent = text;
  $('landing').classList.remove('on'); $('lobby').classList.remove('on'); $('msg').classList.add('on');
  leaving = true; try { peer && peer.destroy(); } catch (e) { }
  role = null;
}
$('msgBtn').onclick = () => { location.href = location.pathname; };
function getName() { const n = cleanName($('nameIn').value, ''); if (n) localStorage.setItem('md-name', n); return n || ('Mage' + Math.floor(Math.random() * 900 + 100)); }
$('nameIn').value = localStorage.getItem('md-name') || '';
$('createBtn').onclick = () => { if (role) return; hostCreate(getName()); history.replaceState(null, '', '?room=' + roomCode + (LOCAL_NET ? '&net=local' : '') + (DEBUG ? '&debug' : '')); };
$('joinBtn').onclick = () => { const c = $('codeIn').value.trim().toUpperCase(); if (c.length < 4) { $('landErr').textContent = 'Enter the room code.'; return; } if (role) return; guestJoin(c, getName()); };
$('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
$('copyBtn').onclick = async () => { const v = $('lobLink').value; try { await navigator.clipboard.writeText(v); } catch (e) { $('lobLink').select(); document.execCommand('copy'); } $('copyBtn').textContent = 'Copied!'; setTimeout(() => $('copyBtn').textContent = 'Copy link', 1500); };
$('startBtn').onclick = () => { if (role === 'host' && G.players.size >= 2 && G.phase === 'lobby') { G.msg = ''; startMatch(); } };
$('renameBtn').onclick = () => {
  const n = cleanName($('lobName').value, ''); if (!n) return; localStorage.setItem('md-name', n);
  if (role === 'host') { const p = G.players.get('h'); p.name = n; metaChanged(); } else if (hostConn && hostConn.open) hostConn.send({ t: 'name', name: n });
};
// auto join from link
if (PARAMS.get('room')) {
  const code = PARAMS.get('room').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  $('codeIn').value = code;
  setTimeout(() => guestJoin(code, getName()), 50);
}

/* ---------- draft click (client side) ---------- */
let earlyFlash = 0;
function onCanvasClick(x, y) {
  const v = currentView; if (!v || v.ph !== 'draft' || !v.D || !v.D.step) return;
  const idx = cardAt(v.D.cards.length, x, y); if (idx < 0) return;
  const s = v.D.step;
  if (!s.players.includes(myId) || v.D.cards[idx][1] !== 'open') return;
  if (s.type === 'race' && hostNow() < s.goAt - 10) { earlyFlash = now(); return; }
  if (role === 'host') onDraftClick(myId, idx, now());
  else if (hostConn && hostConn.open) hostConn.send({ t: 'card', idx, gt: now() });
}
function cardLayout(n) {
  const rects = [];
  if (n <= 5) { const w = 196, h = 280, gap = 22, tot = n * w + (n - 1) * gap, x0 = (W - tot) / 2; for (let i = 0; i < n; i++) rects.push({ x: x0 + i * (w + gap), y: 150, w, h }); }
  else { const w = 196, h = 158, gap = 16, rows = [Math.ceil(n / 2), Math.floor(n / 2)]; let k = 0; rows.forEach((cnt, r) => { const tot = cnt * w + (cnt - 1) * gap, x0 = (W - tot) / 2; for (let i = 0; i < cnt; i++) rects.push({ x: x0 + i * (w + gap), y: 140 + r * (h + 14), w, h, small: true }); k += cnt; }); }
  return rects;
}
function cardAt(n, x, y) { const L = cardLayout(n); for (let i = 0; i < L.length; i++) { const r = L[i]; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i; } return -1; }

/* ===================== FX ===================== */
let parts = [], zaps = [], feed = [], shake = 0;
function burst(x, y, col, n, sp, life, size) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = sp * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.6), max: life, col, size: size * (0.6 + Math.random() * 0.8), g: 300 }); } }
function handleEvents(E) {
  for (const e of E) {
    const col = e.c != null ? COLORS[e.c] : '#fff';
    if (e.k === 'hit') { burst(e.x, e.y, col, 14, 260, 0.45, 4); burst(e.x, e.y, '#fff', 5, 150, 0.25, 3); shake = Math.max(shake, 4); floaters.push({ x: e.x, y: e.y - 10, t: 0, s: '-' + e.d, col }); }
    else if (e.k === 'death') { burst(e.x, e.y, col, 50, 420, 0.9, 6); burst(e.x, e.y, '#fff', 20, 300, 0.6, 3); shake = 12; }
    else if (e.k === 'zap') zaps.push({ ...e, t: 0.25 });
    else if (e.k === 'blink') { burst(e.x1, e.y1, col, 18, 180, 0.4, 4); burst(e.x2, e.y2, col, 18, 180, 0.4, 4); zaps.push({ x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, t: 0.18, col, soft: 1 }); }
    else if (e.k === 'cast') burst(e.x, e.y, col, 5, 120, 0.25, 3);
    else if (e.k === 'spark' || e.k === 'fizz') burst(e.x, e.y, col, e.k === 'fizz' ? 8 : 4, 160, 0.3, 3);
    else if (e.k === 'puff') burst(e.x, e.y, '#cfc6ff', 6, 90, 0.3, 3);
    else if (e.k === 'feed') { feed.push({ t: e.t, life: 4 }); if (feed.length > 5) feed.shift(); }
  }
}
let floaters = [];

/* ===================== RENDER ===================== */
const stars = Array.from({ length: 90 }, (_, i) => ({ x: (i * 137.5) % W, y: (i * 89.3) % 420, s: (i % 3) + 1, p: i }));
let bgCache = null;
function drawBackground() {
  if (!bgCache) {
    bgCache = document.createElement('canvas'); bgCache.width = W; bgCache.height = H; const b = bgCache.getContext('2d');
    const g = b.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d0828'); g.addColorStop(0.6, '#2a1650'); g.addColorStop(1, '#3a1d4a'); b.fillStyle = g; b.fillRect(0, 0, W, H);
    b.fillStyle = 'rgba(255,240,200,.9)'; b.beginPath(); b.arc(1050, 110, 46, 0, 7); b.fill(); b.fillStyle = '#2a1650'; b.beginPath(); b.arc(1030, 98, 40, 0, 7); b.globalAlpha = 0.25; b.fill(); b.globalAlpha = 1;
    b.fillStyle = '#1a0f33';
    b.beginPath(); b.moveTo(0, 640); for (let x = 0; x <= W; x += 40) b.lineTo(x, 560 + Math.sin(x * 0.013) * 40 + Math.sin(x * 0.05) * 12); b.lineTo(W, H); b.lineTo(0, H); b.fill();
    b.fillStyle = '#140b28'; // castle
    const towers = [[60, 420, 50], [300, 470, 40], [640, 380, 60], [960, 450, 44], [1180, 410, 52]];
    for (const [x, y, w] of towers) { b.fillRect(x - w / 2, y, w, H - y); b.beginPath(); b.moveTo(x - w / 2 - 8, y); b.lineTo(x, y - w * 1.2); b.lineTo(x + w / 2 + 8, y); b.fill(); b.fillStyle = 'rgba(255,200,90,.5)'; b.fillRect(x - 4, y + 30, 8, 14); b.fillStyle = '#140b28'; }
  }
  ctx.drawImage(bgCache, 0, 0);
  const t = now() / 1000;
  for (const s of stars) { ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 1.5 + s.p); ctx.fillStyle = '#fff'; ctx.fillRect(s.x, s.y, s.s, s.s); }
  ctx.globalAlpha = 1;
}
function drawPlatforms() {
  for (const p of PLATFORMS) {
    const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h); g.addColorStop(0, '#6b5a8f'); g.addColorStop(1, '#3a2d58');
    ctx.fillStyle = g; ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#9d8cff'; ctx.globalAlpha = 0.55; ctx.fillRect(p.x, p.y, p.w, 3); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let x = p.x + 30; x < p.x + p.w; x += 46) ctx.fillRect(x, p.y + 4, 2, p.h - 4);
  }
}
function metaPlayer(id) { return meta && meta.players.find(p => p.id === id); }
function drawMage(p, isMe) {
  const [id, x, y, aimRaw, hp, maxHp, alive, ch, maxCh, blinkFrac, burn, slow, vx, face] = p;
  if (!alive) return;
  const mp = metaPlayer(id); const ci = mp ? mp.ci : 0, col = COLORS[ci], dk = DARK[ci];
  let aim = aimRaw;
  if (isMe && role === 'guest') aim = Math.atan2(mouse.y - (y - 30), mouse.x - x);
  const t = now() / 1000, bob = Math.sin(t * 10) * Math.min(1, Math.abs(vx) / 200) * 2;
  const fx = Math.cos(aim) >= 0 ? 1 : -1;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 0, 16, 4, 0, 0, 7); ctx.fill();
  // robe
  ctx.fillStyle = slow ? '#9fdcff' : col;
  ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(15, 0); ctx.lineTo(8, -32 + bob); ctx.lineTo(-8, -32 + bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dk; ctx.fillRect(-15, -4, 30, 4);
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-2, -30 + bob, 4, 28);
  // head
  ctx.fillStyle = '#f2d2b0'; ctx.beginPath(); ctx.arc(0, -37 + bob, 7, 0, 7); ctx.fill();
  ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(-6, -35 + bob); ctx.lineTo(6, -35 + bob); ctx.lineTo(fx * 2, -22 + bob); ctx.fill(); // beard
  ctx.fillStyle = '#222'; ctx.fillRect(fx * 3 - 1, -39 + bob, 2, 2);
  // hat
  ctx.fillStyle = dk; ctx.beginPath(); ctx.ellipse(0, -42 + bob, 13, 3.5, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-8, -43 + bob); ctx.lineTo(8, -43 + bob); ctx.lineTo(-fx * 10, -64 + bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(-7, -46 + bob, 14, 3);
  // staff
  const sx = Math.cos(aim), sy = Math.sin(aim);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-sx * 10, -30 - sy * 10 + 14); ctx.lineTo(sx * 26, -30 + sy * 26); ctx.stroke();
  ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(sx * 28, -30 + sy * 28, 4.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  ctx.restore();
  if (burn && Math.random() < 0.5) parts.push({ x: x + (Math.random() - 0.5) * 20, y: y - Math.random() * 40, vx: 0, vy: -60, life: 0.4, max: 0.4, col: '#ff8a2b', size: 3, g: -100 });
  // name + hp
  ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
  const nm = mp ? mp.name : '?';
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(nm, x + 1, y - 81); ctx.fillStyle = isMe ? '#fff' : col; ctx.fillText(nm, x, y - 82);
  const bw = 44; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - bw / 2 - 1, y - 76, bw + 2, 7);
  ctx.fillStyle = hp / maxHp > 0.35 ? '#5be37a' : '#ff5a5a'; ctx.fillRect(x - bw / 2, y - 75, bw * clamp(hp / maxHp, 0, 1), 5);
  for (let i = 0; i < maxCh && i < 9; i++) { ctx.fillStyle = i < ch ? '#7fd0ff' : 'rgba(127,208,255,.2)'; ctx.fillRect(x - bw / 2 + i * (bw / Math.min(maxCh, 9)), y - 67, bw / Math.min(maxCh, 9) - 2, 3); }
}
function drawProj(r) {
  const [id, x, y, rad, c] = r, col = COLORS[c];
  parts.push({ x: x + (Math.random() - 0.5) * rad, y: y + (Math.random() - 0.5) * rad, vx: 0, vy: 0, life: 0.25, max: 0.25, col, size: rad * 0.8, g: 0 });
  ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 18; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(x, y, rad * 0.45, 0, 7); ctx.fill(); ctx.restore();
}
function drawFx(dt) {
  for (const p of parts) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  parts = parts.filter(p => p.life > 0); if (parts.length > 1500) parts.splice(0, parts.length - 1500);
  ctx.globalCompositeOperation = 'lighter';
  for (const p of parts) { ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * p.life / p.max), 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  for (const z of zaps) {
    z.t -= dt; ctx.strokeStyle = z.col || '#bfe6ff'; ctx.globalAlpha = clamp(z.t * 5, 0, 1); ctx.lineWidth = z.soft ? 6 : 3; ctx.shadowColor = '#9fdcff'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(z.x1, z.y1);
    if (z.soft) ctx.lineTo(z.x2, z.y2); else for (let i = 1; i <= 6; i++) { const t = i / 6; ctx.lineTo(lerp(z.x1, z.x2, t) + (i < 6 ? (Math.random() - 0.5) * 24 : 0), lerp(z.y1, z.y2, t) + (i < 6 ? (Math.random() - 0.5) * 24 : 0)); }
    ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }
  zaps = zaps.filter(z => z.t > 0);
  ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center';
  for (const f of floaters) { f.t += dt; ctx.globalAlpha = clamp(1 - f.t, 0, 1); ctx.fillStyle = '#fff'; ctx.fillText(f.s, f.x, f.y - f.t * 40); }
  floaters = floaters.filter(f => f.t < 1); ctx.globalAlpha = 1;
}
function txt(s, x, y, size, col, align, weight) { ctx.font = (weight || 'bold') + ' ' + size + 'px system-ui'; ctx.textAlign = align || 'center'; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(s, x + 2, y + 2); ctx.fillStyle = col || '#fff'; ctx.fillText(s, x, y); }
function drawScoreboard() {
  if (!meta) return;
  const ps = meta.players, n = ps.length, w = Math.min(200, (W - 40) / n), x0 = W / 2 - n * w / 2;
  ps.forEach((p, i) => {
    const x = x0 + i * w + w / 2;
    ctx.fillStyle = 'rgba(10,6,30,.6)'; ctx.fillRect(x - w / 2 + 4, 6, w - 8, 40);
    txt(p.name + (p.id === myId ? ' (you)' : ''), x, 22, 13, COLORS[p.ci]);
    for (let k = 0; k < WIN_ROUNDS; k++) { ctx.fillStyle = k < p.wins ? COLORS[p.ci] : 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.arc(x - (WIN_ROUNDS - 1) * 7 + k * 14, 36, 5, 0, 7); ctx.fill(); }
  });
}
function drawMyHud(v) {
  const me = v.P.find(p => p[0] === myId), mp = metaPlayer(myId); if (!mp) return;
  ctx.fillStyle = 'rgba(10,6,30,.65)'; ctx.fillRect(10, H - 36, W - 20, 28);
  ctx.font = '18px system-ui'; ctx.textAlign = 'left'; let x = 18;
  if (me) {
    txt('Mana ' + me[7] + '/' + me[8], x, H - 16, 14, '#7fd0ff', 'left'); x += 100;
    txt(me[9] > 0 ? 'Blink ' + Math.round((1 - me[9]) * 100) + '%' : 'Blink ready', x, H - 16, 14, me[9] > 0 ? '#aaa' : '#c9a6ff', 'left'); x += 110;
  }
  const counts = {}; for (const k of mp.owned) counts[k] = (counts[k] || 0) + 1;
  for (const k in counts) { ctx.font = '16px system-ui'; ctx.fillStyle = '#fff'; ctx.fillText(UPG[k].icon + (counts[k] > 1 ? '×' + counts[k] : ''), x, H - 15); x += counts[k] > 1 ? 44 : 26; }
  txt('A/D move · W/Space jump (x2) · S drop · Mouse aim · Click cast · Shift blink', W - 18, H - 16, 13, 'rgba(255,255,255,.6)', 'right', 'normal');
}
function drawFeed(dt) { feed.forEach(f => f.life -= dt); feed = feed.filter(f => f.life > 0); feed.forEach((f, i) => { ctx.globalAlpha = clamp(f.life, 0, 1); txt(f.t, W - 16, 70 + i * 20, 14, '#ddd', 'right', '600'); }); ctx.globalAlpha = 1; }
function drawCursor(x, y, col, name) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 20); ctx.lineTo(5, 15); ctx.lineTo(9, 24); ctx.lineTo(12, 22); ctx.lineTo(8, 14); ctx.lineTo(15, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.font = 'bold 12px system-ui'; const w = ctx.measureText(name).width + 10;
  ctx.fillStyle = col; ctx.fillRect(14, 22, w, 17); ctx.fillStyle = '#000'; ctx.textAlign = 'left'; ctx.fillText(name, 19, 35);
  ctx.restore();
}
function wrapText(s, maxW) { const words = s.split(' '), lines = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; }
function drawDraft(v) {
  const D = v.D; if (!D) return;
  ctx.fillStyle = 'rgba(8,4,24,.82)'; ctx.fillRect(0, 0, W, H);
  txt('UPGRADE DRAFT', W / 2, 44, 30, '#ffd23d');
  const s = D.step, hn = hostNow();
  const nm = id => { const p = metaPlayer(id); return p ? p.name : '?'; };
  const colOf = id => { const p = metaPlayer(id); return p ? COLORS[p.ci] : '#fff'; };
  let banner = '', bcol = '#fff', sub = '';
  if (s) {
    const mine = s.players.includes(myId);
    if (s.type === 'pick') { banner = mine ? 'Your pick! Choose a card' : nm(s.players[0]) + ' is picking...'; bcol = colOf(s.players[0]); }
    else if (s.type === 'ban') { banner = mine ? 'Ban a card! It is removed for everyone' : nm(s.players[0]) + ' is banning a card...'; bcol = '#ff6b6b'; }
    else {
      const rem = s.goAt - hn;
      sub = 'Tied: ' + s.players.map(nm).join(' vs ') + ' — fastest click takes the card';
      if (rem > 0) { banner = (mine ? 'Get ready... ' : 'Race starting... ') + Math.ceil(rem / 1000); bcol = '#ffd23d'; }
      else { banner = mine ? 'CLICK A CARD NOW!' : 'Race in progress!'; bcol = (Math.floor(now() / 150) % 2) ? '#ffd23d' : '#fff'; }
    }
    const left = Math.max(0, s.deadline - hn);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(W / 2 - 200, 102, 400, 4); ctx.fillStyle = '#9d8cff'; ctx.fillRect(W / 2 - 200, 102, 400 * clamp(left / 20000, 0, 1), 4);
  }
  txt(banner, W / 2, 86, 24, bcol);
  if (sub) txt(sub, W / 2, 128, 14, '#ddd', 'center', '600');
  if (now() - earlyFlash < 700) txt('Too early! Wait for the countdown', W / 2, 128 + 0, 16, '#ff6b6b');
  // cards
  const L = cardLayout(D.cards.length);
  const hover = cardAt(D.cards.length, mouse.x, mouse.y);
  const canAct = s && s.players.includes(myId) && (s.type !== 'race' || hn >= s.goAt - 10);
  D.cards.forEach((c, i) => {
    const [k, st, by] = c, r = L[i], u = UPG[k];
    const hov = hover === i && st === 'open' && canAct;
    ctx.save(); ctx.translate(r.x + r.w / 2, r.y + r.h / 2); if (hov) ctx.scale(1.05, 1.05); ctx.translate(-r.w / 2, -r.h / 2);
    const g = ctx.createLinearGradient(0, 0, 0, r.h); g.addColorStop(0, '#3b2a7a'); g.addColorStop(1, '#1a1240');
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(0, 0, r.w, r.h, 12); ctx.fill();
    ctx.lineWidth = hov ? 4 : 2; ctx.strokeStyle = st === 'picked' ? colOf(by) : st === 'banned' ? '#ff4d4d' : (hov ? '#ffd23d' : '#7b5cff'); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = (r.small ? 34 : 54) + 'px system-ui'; ctx.fillStyle = '#fff'; ctx.fillText(u.icon, r.w / 2, r.small ? 46 : 84);
    ctx.font = 'bold ' + (r.small ? 16 : 19) + 'px system-ui'; ctx.fillStyle = '#ffd23d'; ctx.fillText(u.name, r.w / 2, r.small ? 76 : 130);
    ctx.font = (r.small ? 13 : 15) + 'px system-ui'; ctx.fillStyle = '#e6e0ff';
    wrapText(u.desc, r.w - 24).forEach((ln, j) => ctx.fillText(ln, r.w / 2, (r.small ? 98 : 162) + j * (r.small ? 16 : 20)));
    if (st !== 'open') {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.roundRect(0, 0, r.w, r.h, 12); ctx.fill();
      if (st === 'banned') { ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(20, 20); ctx.lineTo(r.w - 20, r.h - 20); ctx.moveTo(r.w - 20, 20); ctx.lineTo(20, r.h - 20); ctx.stroke(); }
      ctx.fillStyle = st === 'banned' ? '#ff6b6b' : colOf(by); ctx.font = 'bold 16px system-ui';
      ctx.fillText(st === 'banned' ? 'BANNED' : 'TAKEN', r.w / 2, r.h - 34); ctx.font = '13px system-ui'; ctx.fillText('by ' + nm(by), r.w / 2, r.h - 16);
    }
    ctx.restore();
  });
  // players panel
  const ps = meta ? meta.players.slice().sort((a, b) => a.wins - b.wins) : [];
  const py = 500, colW = ps.length > 3 ? (W - 80) / 2 : W - 80;
  ctx.fillStyle = 'rgba(20,14,50,.85)'; ctx.fillRect(30, py - 18, W - 60, 196);
  txt('Order: lowest score first · picks / ban / race shown above', 44, py, 13, '#aaa', 'left', '600');
  ps.forEach((p, i) => {
    const colI = ps.length > 3 ? Math.floor(i / 3) : 0, row = ps.length > 3 ? i % 3 : i;
    const x = 44 + colI * colW, y = py + 30 + row * 48;
    const active = s && s.players.includes(p.id);
    if (active) { ctx.fillStyle = 'rgba(255,210,61,.15)'; ctx.fillRect(x - 8, y - 20, colW - 10, 44); txt('▶', x - 2, y + 2, 14, '#ffd23d', 'left'); }
    txt(p.name + (p.id === myId ? ' (you)' : ''), x + 16, y, 15, COLORS[p.ci], 'left');
    txt(p.wins + ' win' + (p.wins === 1 ? '' : 's'), x + 16, y + 18, 12, '#ccc', 'left', '600');
    const counts = {}; for (const k of p.owned) counts[k] = (counts[k] || 0) + 1; let ox = x + 180;
    ctx.font = '17px system-ui'; ctx.textAlign = 'left';
    for (const k in counts) { ctx.fillStyle = '#fff'; ctx.fillText(UPG[k].icon + (counts[k] > 1 ? '×' + counts[k] : ''), ox, y + 10); ox += counts[k] > 1 ? 44 : 26; if (ox > x + colW - 30) break; }
  });
  if (D.race) txt('⚡ ' + nm(D.race.pid) + ' won the race in ' + D.race.ms + ' ms', W / 2, 480, 15, colOf(D.race.pid));
  else if (D.log && D.log.length) txt(D.log[D.log.length - 1], W / 2, 480, 14, '#ccc', 'center', '600');
  // live cursors of everyone else
  if (v.C) for (const id in v.C) { if (id === myId) continue; const c = v.C[id]; drawCursor(c[0], c[1], colOf(id), nm(id)); }
}
let currentView = null, lastFrame = now();
function render() {
  const t = now(), dt = Math.min(0.05, (t - lastFrame) / 1000); lastFrame = t;
  const v = role === 'host' ? hostView.latest : role === 'guest' ? interpView() : null;
  currentView = v;
  ctx.save();
  if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake = Math.max(0, shake - dt * 40); }
  drawBackground(); drawPlatforms();
  if (v && v.ph !== 'lobby') {
    for (const r of v.R) drawProj(r);
    for (const p of v.P) drawMage(p, p[0] === myId);
    drawFx(dt);
    ctx.restore(); ctx.save();
    drawScoreboard(); drawFeed(dt);
    if (v.ph === 'countdown') { const n = Math.ceil(v.pe / 1000); txt(n > 0 ? String(n) : 'FIGHT!', W / 2, H / 2 - 40, 90, '#ffd23d'); txt('Round ' + (meta ? meta.round : ''), W / 2, H / 2 + 10, 26, '#fff'); }
    if (v.ph === 'play' && meta && v.pe === 0) { }
    if (v.ph === 'roundEnd' && meta) { const w = metaPlayer(meta.roundWinner); txt(w ? w.name + ' wins the round!' : 'Draw!', W / 2, H / 2 - 40, 50, w ? COLORS[w.ci] : '#fff'); txt('Upgrade draft next...', W / 2, H / 2 + 5, 20, '#ddd'); }
    if (v.ph === 'over' && meta) {
      ctx.fillStyle = 'rgba(8,4,24,.75)'; ctx.fillRect(0, 0, W, H);
      const w = metaPlayer(meta.matchWinner); txt('🏆 ' + (w ? w.name : '?') + ' wins the match!', W / 2, 250, 54, w ? COLORS[w.ci] : '#fff');
      meta.players.slice().sort((a, b) => b.wins - a.wins).forEach((p, i) => txt(p.name + ' — ' + p.wins, W / 2, 320 + i * 34, 24, COLORS[p.ci]));
      txt('Returning to the lobby...', W / 2, 600, 18, '#bbb', 'center', '600');
    }
    if (v.ph === 'draft') drawDraft(v);
    if (v.ph !== 'draft' && v.ph !== 'over') drawMyHud(v);
  } else { drawFx(dt); }
  ctx.restore();
  if (role === 'guest' && myRtt) txt('ping ' + myRtt + ' ms', 10, 16, 11, 'rgba(255,255,255,.4)', 'left', 'normal');
  requestAnimationFrame(render);
}
requestAnimationFrame(render);

/* ---------- unthrottled tick (worker timer keeps host simulating when tab is in background) ---------- */
let acc = 0, lastTick = now(), lastBcast = 0, lastPing = 0, lastGuestSend = 0;
function tick() {
  const t = now();
  if (role === 'host') {
    acc += Math.min(0.25, (t - lastTick) / 1000);
    while (acc >= DT) { hostTick(DT); acc -= DT; }
    if (t - lastBcast >= 33) { lastBcast = t; broadcast(); }
    if (t - lastPing >= (G.phase === 'draft' ? 400 : 1000)) { lastPing = t; hostPing(); }
  } else if (role === 'guest') {
    if (t - lastGuestSend >= 25) { lastGuestSend = t; guestSend(); }
    if (lastHostMsg && !leaving && t - lastHostMsg > 8000) fail('Host disconnected', 'Lost connection to the host (no data for 8 seconds).');
  }
  lastTick = t;
}
try {
  const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),8)'], { type: 'text/javascript' })));
  wk.onmessage = tick;
} catch (e) { setInterval(tick, 8); }
addEventListener('beforeunload', () => { leaving = true; try { peer && peer.destroy(); } catch (e) { } });

/* ---------- debug/test hooks ---------- */
window.__md = {
  get role() { return role; }, get myId() { return myId; }, get meta() { return meta; }, get view() { return currentView; }, get code() { return roomCode; }, G,
  cardRects: n => cardLayout(n),
  debugEndRound: DEBUG ? (winnerId) => { if (role !== 'host' || G.phase !== 'play') return false; for (const p of G.players.values()) if (p.id !== winnerId) { p.alive = false; } return true; } : undefined,
};
