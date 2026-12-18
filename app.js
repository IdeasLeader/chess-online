'use strict';
// Chess Online client. Rules come from engine.js (start, legal, apply, inCheck, san, R, F).
const $ = id => document.getElementById(id);
const IMG = p => p + '.png';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BOTS = [
  { n: 'Pebble', p: 'P', c: '#94a3b8', d: 'Moves at random. Pure chaos.' },
  { n: 'Rookie', p: 'N', c: '#4ade80', d: 'Grabs free pieces, blunders a lot.' },
  { n: 'Scout', p: 'B', c: '#38bdf8', d: 'Thinks one move ahead.' },
  { n: 'Knight Rider', p: 'R', c: '#f59e0b', d: 'Never hangs a piece.' },
  { n: 'Iron Queen', p: 'Q', c: '#f43f5e', d: 'Looks 4 moves deep.' }];
const TC_ON = [[60, '1 min'], [180, '3 min'], [300, '5 min'], [600, '10 min'], [900, '15 min']];
const TC_BOT = [...TC_ON, [0, 'No limit']];
const tcName = t => (t ? t / 60 + ' min' : 'No limit');
const ICON = {
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3"/></svg>',
  flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  half: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 010 18z" fill="currentColor"/></svg>',
  again: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 11-2.3-5.7M20 4v5h-5"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 20l18-8L3 4v6l12 2-12 2z"/></svg>',
};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const settings = Object.assign({ theme: 'brown', hints: true, anim: true }, store.get('chess_set', {}));
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const letterAv = name => `<span style="display:grid;place-items:center;width:100%;height:100%;background:hsl(${hue(name)} 45% 35%);color:#fff">${esc(String(name || '?')[0].toUpperCase())}</span>`;
const ago = ts => { const s = (Date.now() - ts) / 1000; return s < 60 ? 'just now' : s < 3600 ? (s / 60 | 0) + 'm ago' : s < 86400 ? (s / 3600 | 0) + 'h ago' : (s / 86400 | 0) + 'd ago'; };

// ---------- state ----------
let token = store.get('chess_token', null), me = null, sock = null;
let friends = { friends: [], reqIn: [], reqOut: [] };
let tab = store.get('chess_tab', 'online'), tcOn = store.get('chess_tcOn', 300), selBot = 3, tcBot = 300, side = 'w';
let mode = null;                 // null = menu preview, 'bot', 'online'
let S = start(), hist = [], sel = null, targets = [], last = null, flipped = false, hc = 'w', over = false, busy = false, gid = 0;
let times = { w: 0, b: 0 }, gameTc = 0, pendingPromo = null;
let og = null, ogAt = 0;         // latest online game from the server, and when it arrived
let queueState = { searching: false }, page = 'play';

// ---------- toasts ----------
function toast(msg, actions) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 300); };
  if (actions) {
    const b = document.createElement('div'); b.className = 'btns';
    actions.forEach(([label, fn, primary]) => { const x = document.createElement('button'); x.textContent = label; if (primary) x.className = 'w'; x.onclick = () => { fn(); close(); }; b.appendChild(x); });
    t.appendChild(b);
  }
  $('toasts').appendChild(t); setTimeout(close, actions ? 30000 : 3500);
}

// ---------- accounts ----------
let authMode = 'login';
function openAuth(m) { authMode = m || 'login'; syncAuth(); $('authErr').textContent = ''; $('authM').classList.add('show'); setTimeout(() => $('authName').focus(), 60); }
function syncAuth() {
  const l = authMode === 'login';
  $('authT').textContent = l ? 'Log in' : 'Create account'; $('authGo').textContent = l ? 'Log in' : 'Sign up';
  $('authSwap').textContent = l ? 'New here? Create an account' : 'Have an account? Log in';
  $('authPass').autocomplete = l ? 'current-password' : 'new-password';
}
$('authSwap').onclick = e => { e.preventDefault(); authMode = authMode === 'login' ? 'signup' : 'login'; syncAuth(); $('authErr').textContent = ''; };
$('authM').onclick = e => { if (e.target.id === 'authM') $('authM').classList.remove('show'); };
$('authForm').onsubmit = async e => {
  e.preventDefault(); $('authErr').textContent = ''; $('authGo').disabled = true;
  try {
    const r = await fetch('/api/' + (authMode === 'login' ? 'login' : 'register'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('authName').value.trim(), pass: $('authPass').value }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong');
    token = j.token; store.set('chess_token', token); me = j.user; $('authPass').value = '';
    $('authM').classList.remove('show'); connect(); renderMe(); route(); toast('Welcome, ' + me.name + '!');
  } catch (err) { $('authErr').textContent = err.message === 'Failed to fetch' ? "Can't reach the server" : err.message; }
  $('authGo').disabled = false;
};
async function logout() {
  try { await fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }); } catch (e) {}
  token = null; me = null; store.set('chess_token', null); sock?.disconnect(); sock = null;
  friends = { friends: [], reqIn: [], reqOut: [] }; syncFrDot();
  if (mode === 'online') goHome();
  renderMe(); location.hash = ''; route();
}

// ---------- server connection ----------
function connect() {
  if (!token || typeof io === 'undefined') return;
  sock?.disconnect();
  sock = io({ auth: { token } });
  sock.on('connect_error', e => { if (e.message === 'auth') { token = null; store.set('chess_token', null); me = null; sock.disconnect(); sock = null; renderMe(); } });
  sock.on('me', u => { const first = !me; me = u; renderMe(); if (first && page === 'play' && location.hash.length > 1) route(); });
  sock.on('friends', f => { friends = f; syncFrDot(); if (page === 'friends') renderFriendList(); });
  sock.on('queue', q => { queueState = q; if (q.searching) { if (mode !== 'online' || over) view('search'); } else if ($('vSearch').classList.contains('show')) view(mode ? 'game' : 'setup'); syncSearch(); });
  sock.on('game', onGame);
  sock.on('chat:game', ({ id, msg }) => { if (og && og.id === id) { og.chat.push(msg); addChat(msg); } });
  sock.on('toast', t => toast(t.msg));
  sock.on('challenge', ({ from, tc }) => toast(`${from.name} (${from.elo}) challenges you to a ${tcName(tc)} game`,
    [['Accept', () => sock.emit('challenge:accept', { from: from.id }), true], ['Decline', () => sock.emit('challenge:decline', { from: from.id })]]));
  sock.on('dm', onDM);
  sock.on('dm:history', ({ with: w, msgs }) => { dmCache[w] = msgs; if (page === 'friends' && dmWith === w) renderThread(); });
}
const syncFrDot = () => { const n = friends.reqIn.length; $('frDot').textContent = n; $('frDot').classList.toggle('on', n > 0); };

// ---------- navigation ----------
function route() {
  const [p, arg] = decodeURIComponent(location.hash.slice(1)).split('/');
  page = ['leaderboard', 'friends', 'profile'].includes(p) ? p : 'play';
  if ((page === 'friends' || (page === 'profile' && !arg)) && !me) { page = 'play'; if (!token) openAuth(); }
  document.querySelectorAll('.nav[data-go]').forEach(b => b.classList.toggle('on', !b.classList.contains('logo') && b.dataset.go === page));
  $('main').classList.toggle('page', page !== 'play');
  if (page !== 'play') $('endM').classList.remove('show');
  if (page === 'leaderboard') renderLeaderboard();
  if (page === 'friends') renderFriendsPage();
  if (page === 'profile') renderProfile(arg || me.name);
}
addEventListener('hashchange', route);
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
  const g = b.dataset.go;
  if ((g === 'friends' || g === 'profile') && !me) return openAuth();
  if (g === 'play') { history.replaceState(null, '', location.pathname); route(); } else location.hash = g;
});
function renderMe() {
  $('navMe').innerHTML = me ? `<span class="meav" style="width:100%;height:100%;border-radius:12px;overflow:hidden">${letterAv(me.name)}</span>` : '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z"/></svg>';
  $('navMe').title = me ? me.name : 'Log in';
  $('onlineMe').innerHTML = me
    ? `<div class="me-chip"><div class="pav">${letterAv(me.name)}</div><div><b>${esc(me.name)}</b><br><small>Rating ${me.elo} · ${me.games} games</small></div></div>`
    : `<p class="note" style="margin:4px 0">Play rated games against people around the world. Make a free account to get a rating, add friends and climb the leaderboard.</p>`;
  syncPlayBtn(); bars();
}

// ---------- menu ----------
function buildMenu() {
  BOTS.forEach((b, i) => {
    const el = document.createElement('button'); el.className = 'bot' + (i === selBot ? ' on' : ''); el.style.setProperty('--c', b.c); el.style.animationDelay = i * 50 + 'ms';
    el.innerHTML = `<div class="pav"><img src="${IMG('b' + b.p)}" alt=""></div><span><b>${b.n}</b><small>${b.d}</small></span><span class="badge">LV ${i + 1}</span>`;
    el.onclick = () => { selBot = i; [...$('bots').children].forEach((x, j) => x.classList.toggle('on', j === i)); bars(); };
    $('bots').appendChild(el);
  });
  const tcGrid = (el, list, get, setV) => list.forEach(([v, t]) => {
    const b = document.createElement('button'); b.className = 'tc' + (v === get() ? ' on' : ''); b.innerHTML = ICON.clock + t;
    b.onclick = () => { setV(v); [...el.children].forEach(x => x.classList.toggle('on', x === b)); bars(); }; el.appendChild(b);
  });
  tcGrid($('tcsOnline'), TC_ON, () => tcOn, v => { tcOn = v; store.set('chess_tcOn', v); });
  tcGrid($('tcsBot'), TC_BOT, () => tcBot, v => { tcBot = v; });
  $('sideSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; side = b.dataset.v; [...$('sideSeg').children].forEach(x => x.classList.toggle('on', x === b)); if (!mode) { flipped = side === 'b'; render(); } };
  $('tabOnline').onclick = () => setTab('online'); $('tabBots').onclick = () => setTab('bots');
  setTab(tab);
}
function setTab(t) {
  tab = t; store.set('chess_tab', t);
  $('tabOnline').classList.toggle('on', t === 'online'); $('tabBots').classList.toggle('on', t === 'bots');
  $('onlineSetup').hidden = t !== 'online'; $('botSetup').hidden = t !== 'bots';
  if (!mode) { flipped = t === 'bots' && side === 'b'; render(); }
  syncPlayBtn();
}
function syncPlayBtn() { $('playBtn').querySelector('span').textContent = tab === 'online' && !me ? 'Sign up to play' : 'Play'; }
$('playBtn').onclick = () => {
  if (tab === 'bots') return startBot();
  if (!me) return openAuth('signup');
  if (!sock || !sock.connected) return toast('Connecting to the server, try again in a second');
  sock.emit('queue:join', { tc: tcOn });
};
$('cancelSearch').onclick = () => sock?.emit('queue:leave');
function view(v) { ['Setup', 'Search', 'Game'].forEach(n => $('v' + n).classList.toggle('show', v === n.toLowerCase())); }
function syncSearch() { $('searchTc').textContent = tcName(queueState.tc) + ' · Rated'; }
function goHome() {
  if (mode === 'online' && og && og.status === 'playing') return toast('Finish or resign your game first');
  gid++; busy = false; think(false); mode = null; og = null; over = false;
  S = start(); hist = []; last = null; sel = null; targets = []; flipped = tab === 'bots' && side === 'b'; hidePromo();
  $('endM').classList.remove('show'); view(queueState.searching ? 'search' : 'setup'); render(); renderMoves();
}

// ---------- player bars + clocks ----------
const fmt = t => { t = Math.max(0, t); if (t < 20) return (t | 0) + '.' + ((t * 10 | 0) % 10); const m = t / 60 | 0, s = t % 60 | 0; return m + ':' + String(s).padStart(2, '0'); };
const PV = { P: 1, N: 3, B: 3, R: 5, Q: 9 };
function caps(color) {
  const other = color === 'w' ? 'b' : 'w', cnt = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, theirs = { P: 0, N: 0, B: 0, R: 0, Q: 0 }, mine = { P: 0, N: 0, B: 0, R: 0, Q: 0 };
  for (const p of S.b) if (p && p[1] !== 'K') (p[0] === other ? theirs : mine)[p[1]]++;
  let html = '', mat = 0;
  for (const k of ['P', 'N', 'B', 'R', 'Q']) { for (let i = 0; i < Math.max(0, cnt[k] - theirs[k]); i++) html += `<img src="${IMG(other + k)}" alt="">`; mat += (mine[k] - theirs[k]) * PV[k]; }
  return html + (mat > 0 ? `<em>+${mat}</em>` : '');
}
function who(col) {
  if (mode === 'online') {
    const p = col === 'w' ? og.white : og.black;
    return { av: letterAv(p.name), name: esc(p.name), elo: p.elo, dc: og.status === 'playing' && og.dc.includes(p.id) };
  }
  const youCol = mode === 'bot' ? hc : (tab === 'bots' && side === 'b' ? 'b' : 'w');
  if (col === youCol) return me ? { av: letterAv(me.name), name: esc(me.name), elo: me.elo } : { av: `<img src="${IMG(col + 'K')}" alt="">`, name: 'You' };
  if (mode === 'bot' || tab === 'bots') { const b = BOTS[mode === 'bot' ? botLv : selBot]; return { av: `<img src="${IMG(col + b.p)}" alt="">`, bg: `color-mix(in srgb,${b.c} 25%,#202024)`, name: b.n, elo: 'LV ' + ((mode === 'bot' ? botLv : selBot) + 1) }; }
  return { av: '<span style="font-size:20px;color:var(--mut)">?</span>', name: 'Opponent' };
}
const clockTc = () => (mode === 'online' ? og.tc : mode === 'bot' ? gameTc : tab === 'online' ? tcOn : tcBot);
function clockVal(col) {
  if (mode === 'online') { const run = og.status === 'playing' && og.clockRuns && og.turn === col; return (og.times[col] - (run ? performance.now() - ogAt : 0)) / 1000; }
  if (mode === 'bot') return times[col];
  return clockTc();
}
const clockOn = col => (mode === 'online' ? og.status === 'playing' && og.turn === col : mode === 'bot' && !over && S.turn === col);
function bars() {
  [['barT', flipped ? 'w' : 'b'], ['barB', flipped ? 'b' : 'w']].forEach(([id, col]) => {
    const el = $(id), w = who(col);
    el.querySelector('.pav').innerHTML = w.av; el.querySelector('.pav').style.background = w.bg || '';
    el.querySelector('b').innerHTML = w.name + (w.elo != null ? `<small>(${w.elo})</small>` : '') + (w.dc ? '<span class="dc">disconnected</span>' : '');
    el.querySelector('.caps').innerHTML = caps(col);
    const ck = el.querySelector('.clock'); ck.dataset.c = col; ck.hidden = !clockTc();
  });
  tickClocks();
}
function tickClocks() {
  document.querySelectorAll('.clock').forEach(ck => {
    const c = ck.dataset.c; if (!c || ck.hidden) return;
    const v = clockVal(c); ck.textContent = fmt(v);
    ck.classList.toggle('on', clockOn(c)); ck.classList.toggle('low', (mode === 'bot' || mode === 'online') && v < 20);
  });
}
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
  if (mode === 'bot' && !over && gameTc && hist.length) { times[S.turn] -= dt; if (times[S.turn] <= 0) { times[S.turn] = 0; finishBot(S.turn === 'w' ? 'b' : 'w', 'on time'); } }
  tickClocks();
  if (mode === 'online' && og.status === 'playing' && og.firstMoveLeft != null) {
    const left = Math.max(0, (og.firstMoveLeft - (now - ogAt)) / 1000 | 0);
    think(true, og.turn === hc ? `Make your first move: ${left}s` : `Waiting for opponent's first move: ${left}s`, false);
  } else if (mode === 'online') think(false);
  if (queueState.searching) { const s = Math.max(0, (Date.now() - (queueState.since || Date.now())) / 1000 | 0); $('searchTime').textContent = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); }
}, 100);
function think(on, text, dots = true) { $('think').classList.toggle('off', !on); if (on) { $('thinkTxt').textContent = text; $('think').querySelector('.dots').style.display = dots ? '' : 'none'; } }

// ---------- board ----------
const sqN = i => 'abcdefgh'[F(i)] + (8 - R(i));
function tf(i) { const k = flipped ? 63 - i : i; return `translate(calc(var(--s)*${F(k)}),calc(var(--s)*${R(k)}))`; }
function render(anim) {
  const sq = $('sqs'), pc = $('pcs'); sq.innerHTML = ''; pc.innerHTML = ''; $('board').dataset.t = settings.theme;
  const chk = mode && inCheck(S);
  for (let k = 0; k < 64; k++) {
    const i = flipped ? 63 - k : k, p = S.b[i], d = document.createElement('div');
    d.className = 'sq' + ((R(i) + F(i)) % 2 ? ' d' : '');
    if (sel === i) d.classList.add('sel'); else if (last && (i === last.from || i === last.to)) d.classList.add('last');
    if (chk && p === S.turn + 'K') d.classList.add('chk');
    const t = settings.hints && targets.find(m => m.to === i); if (t) d.classList.add(p || t.ep ? 'cap' : 'mv');
    if (k % 8 === 0) d.innerHTML += `<span class="co" style="left:3px;top:2px">${8 - R(i)}</span>`;
    if (k >= 56) d.innerHTML += `<span class="co" style="right:4px;bottom:1px">${'abcdefgh'[F(i)]}</span>`;
    d.onclick = () => click(i); sq.appendChild(d);
    if (p) { const e = document.createElement('div'); e.className = 'pc' + (sel === i ? ' sel' : ''); e.dataset.i = i; e.style.transform = tf(i); e.innerHTML = `<img src="${IMG(p)}" alt="" draggable="false">`; pc.appendChild(e); }
  }
  if (anim) animate(anim);
  bars();
}
function animate({ m, prev }) {
  const dur = RM || !settings.anim ? 0 : 210, ease = 'cubic-bezier(.2,.8,.2,1)';
  const mv = [[m.from, m.to]]; if (m.castle === 'K') mv.push([m.to + 1, m.to - 1]); if (m.castle === 'Q') mv.push([m.to - 2, m.to + 1]);
  const capSq = m.ep ? m.to + (prev.turn === 'w' ? 8 : -8) : m.to, cap = prev.b[capSq];
  if (cap && dur) {
    const g = document.createElement('div'); g.className = 'pc'; g.style.transform = tf(capSq); g.innerHTML = `<img src="${IMG(cap)}" alt="">`; $('pcs').prepend(g);
    g.animate([{ opacity: 1 }, { opacity: 0, transform: tf(capSq) + ' scale(.5)' }], { duration: 240, delay: 130, easing: 'ease-in', fill: 'forwards' }).onfinish = () => g.remove();
  }
  for (const [a, b] of mv) {
    const el = $('pcs').querySelector(`[data-i="${b}"]`); if (!el) continue; el.style.zIndex = 2;
    if (dur) el.animate([{ transform: tf(a) }, { transform: tf(b) }], { duration: dur, easing: ease });
    if (m.promo && b === m.to && dur) el.firstChild.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 340, delay: dur });
  }
}
const myTurn = () => (mode === 'bot' ? !over && !busy && S.turn === hc : mode === 'online' ? og.status === 'playing' && S.turn === hc : false);
function click(i) {
  if (!myTurn() || pendingPromo) return;
  const m = targets.find(m => m.to === i); if (m) { if (m.promo) showPromo(m); else doMove(m); return; }
  const p = S.b[i];
  if (p && p[0] === S.turn && sel !== i) { sel = i; targets = legal(S).filter(m => m.from === i); } else { sel = null; targets = []; }
  render();
}
function doMove(m) {
  const prev = S; hist.push({ S, last, m, san: san(S, m) }); S = apply(S, m); last = m; sel = null; targets = [];
  render({ m, prev }); renderMoves();
  if (mode === 'online') { sock.emit('move', { id: og.id, from: m.from, to: m.to, pp: m.pp }); renderGameButtons(); }
  else { checkBotEnd(); if (botsTurn()) botTurn(0); }
}
function showPromo(m) {
  pendingPromo = m; const k = flipped ? 63 - m.to : m.to, col = F(k), down = R(k) === 0, pk = document.querySelector('#promo .pk');
  pk.style.left = `calc(var(--s)*${col})`; pk.style.top = down ? '0' : 'auto'; pk.style.bottom = down ? 'auto' : '0'; pk.innerHTML = '';
  const list = ['Q', 'N', 'R', 'B']; (down ? list : list.slice().reverse()).forEach(t => {
    const b = document.createElement('button'); b.title = t; b.innerHTML = `<img src="${IMG(S.turn + t)}" alt="">`;
    b.onclick = () => { hidePromo(); doMove({ ...m, pp: t }); }; pk.appendChild(b);
  });
  $('promo').classList.add('show');
}
function hidePromo() { pendingPromo = null; $('promo').classList.remove('show'); }
document.querySelector('#promo .bg').onclick = () => { hidePromo(); sel = null; targets = []; render(); };
function renderMoves() {
  const el = $('mlist'); el.innerHTML = '';
  for (let i = 0; i < hist.length; i += 2) {
    const d = document.createElement('div'), c = hist.length - 1; d.className = 'mrow';
    d.innerHTML = `<em>${i / 2 + 1}.</em><span class="${i === c ? 'cur' : ''}">${esc(hist[i].san)}</span><span class="${i + 1 === c ? 'cur' : ''}">${esc(hist[i + 1] ? hist[i + 1].san : '')}</span>`;
    el.appendChild(d);
  }
  el.scrollTo({ top: el.scrollHeight, behavior: RM ? 'auto' : 'smooth' });
}
function gameButtons(list) {
  const f = $('gBtns'); f.innerHTML = '';
  list.forEach(([icon, label, fn, opt = {}]) => { const b = document.createElement('button'); b.className = 'ib' + (opt.hi ? ' hi' : ''); b.innerHTML = ICON[icon] + esc(label); b.disabled = !!opt.off; b.onclick = fn; f.appendChild(b); });
}
const flip = () => { flipped = !flipped; hidePromo(); render(); };

// ---------- bot games ----------
let botLv = 3, worker = null;
try { worker = new Worker('bot-worker.js'); } catch (e) {}
const botsTurn = () => mode === 'bot' && !over && S.turn !== hc;
function startBot() {
  if (mode === 'online' && og?.status === 'playing') return toast('Finish your online game first');
  mode = 'bot'; og = null; botLv = selBot; gameTc = tcBot; hc = side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side; flipped = hc === 'b';
  S = start(); hist = []; sel = null; targets = []; last = null; over = false; busy = false; gid++; times = { w: gameTc, b: gameTc }; hidePromo();
  const b = BOTS[botLv]; $('gTitle').textContent = 'vs ' + b.n; $('gAv').innerHTML = `<img src="${IMG('b' + b.p)}" alt="">`; $('gAv').style.background = `color-mix(in srgb,${b.c} 25%,#202024)`;
  $('gChat').hidden = true; $('drawBanner').hidden = true; $('endM').classList.remove('show');
  view('game'); render(); renderMoves(); renderGameButtons(); if (botsTurn()) botTurn(500);
}
function botTurn(delay) {
  busy = true; think(true, BOTS[botLv].n + ' is thinking...'); const id = gid, t0 = performance.now() + delay;
  const done = m => setTimeout(() => { if (id !== gid || over) return; busy = false; think(false); if (m) doMove(m); }, Math.max(0, t0 + 420 - performance.now()));
  setTimeout(() => {
    if (id !== gid) return;
    if (worker) { worker.onmessage = e => { if (e.data.id === id) done(e.data.m); }; worker.postMessage({ s: S, lv: botLv, id }); }
    else done(botMove(S, botLv));
  }, delay);
}
function checkBotEnd() { if (legal(S).length) return; if (inCheck(S)) finishBot(S.turn === 'w' ? 'b' : 'w', 'by checkmate'); else finishBot(null, 'by stalemate'); }
function finishBot(winner, how) {
  over = true; busy = false; gid++; think(false); render(); renderGameButtons();
  showEnd(winner === null ? 'Draw' : winner === hc ? 'You Won!' : 'You Lost', (winner === null ? 'Game drawn ' : winner === hc ? 'You won ' : BOTS[botLv].n + ' won ') + how, '',
    [['Play Again', startBot, true], ['Back to Home', goHome]]);
}
function renderGameButtons() {
  if (mode === 'bot') return gameButtons([
    ['undo', 'Takeback', botUndo, { off: busy || !hist.length }], ['flip', 'Flip', flip],
    ['flag', 'Resign', () => finishBot(hc === 'w' ? 'b' : 'w', 'by resignation'), { off: over }], ['plus', 'New', startBot]]);
  if (mode !== 'online') return;
  if (og.status === 'playing') {
    const mine = og.drawOffer === hc, early = og.moves.length < 2;
    gameButtons([
      ['half', mine ? 'Offered' : 'Draw', () => sock.emit('draw:offer', { id: og.id }), { off: mine || early }],
      ['flag', early ? 'Abort' : 'Resign', () => { if (early || confirmResign()) sock.emit('resign', { id: og.id }); }],
      ['flip', 'Flip', flip]]);
  } else {
    const opp = hc === 'w' ? 'b' : 'w', label = og.rematch === hc ? 'Sent' : og.rematch === opp ? 'Accept rematch' : 'Rematch';
    gameButtons([['again', label, () => sock.emit('rematch', { id: og.id }), { off: og.rematch === hc, hi: og.rematch === opp }],
      ['plus', 'New game', () => sock.emit('queue:join', { tc: og.tc })], ['flip', 'Flip', flip], ['home', 'Home', goHome]]);
  }
}
let resignArmed = 0;
function confirmResign() { if (Date.now() - resignArmed < 3000) return true; resignArmed = Date.now(); toast('Tap Resign again to confirm'); return false; }
function botUndo() {
  if (busy || !hist.length) return; $('endM').classList.remove('show'); hidePromo();
  let h = hist.pop(); while (hist.length && h.S.turn !== hc) h = hist.pop();
  S = h.S; last = h.last; sel = null; targets = []; over = false; render(); renderMoves(); renderGameButtons(); if (botsTurn()) botTurn(300);
}

// ---------- online games ----------
function findMove(s, mv) { const m = legal(s).find(x => x.from === mv.from && x.to === mv.to); if (m && m.promo) m.pp = mv.pp || 'Q'; return m; }
function rebuild(moves) {
  S = start(); hist = []; last = null;
  for (const mv of moves) { const m = findMove(S, mv); if (!m) break; hist.push({ S, last, m, san: mv.san }); S = apply(S, m); last = m; }
}
const sameMoves = list => list.every((mv, i) => hist[i] && hist[i].m.from === mv.from && hist[i].m.to === mv.to);
function onGame(v) {
  const isNew = !og || og.id !== v.id, prevStatus = isNew ? null : og.status;
  if (isNew && mode === 'bot' && !over) gid++;
  og = v; ogAt = performance.now();
  let anim = null;
  if (isNew) {
    mode = 'online'; busy = false; over = false; hc = v.white.id === me?.id ? 'w' : 'b'; flipped = hc === 'b'; sel = null; targets = [];
    hidePromo(); $('endM').classList.remove('show'); think(false);
    if (page !== 'play') { history.replaceState(null, '', location.pathname); route(); }
    view('game'); rebuild(v.moves);
    const opp = hc === 'w' ? v.black : v.white;
    $('gTitle').textContent = 'vs ' + opp.name + ' (' + opp.elo + ')'; $('gAv').innerHTML = letterAv(opp.name); $('gAv').style.background = '';
    $('gChat').hidden = false; renderChatAll();
    if (v.status === 'playing' && !v.moves.length) toast(`Game on! You play ${hc === 'w' ? 'White' : 'Black'} vs ${opp.name}`);
  } else if (v.moves.length === hist.length && sameMoves(v.moves)) {
    // already shown (our own move)
  } else if (v.moves.length === hist.length + 1 && sameMoves(v.moves.slice(0, -1))) {
    const mv = v.moves[v.moves.length - 1], prev = S, m = findMove(S, mv);
    if (m) { hist.push({ S, last, m, san: mv.san }); S = apply(S, m); last = m; anim = { m, prev }; } else rebuild(v.moves);
  } else rebuild(v.moves);
  over = v.status !== 'playing';
  if (over || S.turn !== hc) { sel = null; targets = []; if (over) hidePromo(); }
  render(anim); renderMoves(); renderGameButtons();
  const offer = v.status === 'playing' && v.drawOffer && v.drawOffer !== hc;
  $('drawBanner').hidden = !offer; $('drawTxt').textContent = 'Your opponent offers a draw';
  if (prevStatus === 'playing' && v.status === 'over') showOnlineEnd(v);
}
$('drawYes').onclick = () => sock.emit('draw:accept', { id: og.id });
$('drawNo').onclick = () => sock.emit('draw:decline', { id: og.id });
function showOnlineEnd(v) {
  if (v.result === 'aborted') return showEnd('Game Aborted', 'No rating change', '', [['New game', () => sock.emit('queue:join', { tc: v.tc }), true], ['Back to Home', goHome]]);
  const opp = hc === 'w' ? v.black : v.white, d = v.eloChange ? v.eloChange[hc] : 0;
  const t = v.winner === null ? 'Draw' : v.winner === hc ? 'You Won!' : 'You Lost';
  const s = (v.winner === null ? 'Game drawn ' : v.winner === hc ? 'You won ' : opp.name + ' won ') + v.how;
  const before = (hc === 'w' ? v.white : v.black).elo;
  if (me) { me.elo = before + d; renderMe(); }
  showEnd(t, s, `Rating ${before} → ${before + d} <span class="${d >= 0 ? 'up' : 'dn'}">(${d >= 0 ? '+' : ''}${d})</span>`,
    [['Rematch', () => { sock.emit('rematch', { id: v.id }); $('endM').classList.remove('show'); }, true], ['New game', () => { sock.emit('queue:join', { tc: v.tc }); $('endM').classList.remove('show'); }], ['Home', goHome]]);
}
function showEnd(title, sub, eloHtml, buttons) {
  $('endT').textContent = title; $('endS').textContent = sub; $('endElo').innerHTML = eloHtml;
  const b = $('endBtns'); b.innerHTML = '';
  buttons.forEach(([l, fn, w]) => { const x = document.createElement('button'); x.textContent = l; if (w) x.className = 'w'; x.onclick = fn; b.appendChild(x); });
  setTimeout(() => $('endM').classList.add('show'), 650);
}
$('endM').onclick = e => { if (e.target.id === 'endM') $('endM').classList.remove('show'); };
function addChat(m) {
  const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = m.from + ':';
  d.append(b, document.createTextNode(m.text)); $('gMsgs').appendChild(d); $('gMsgs').scrollTop = 1e9;
}
function renderChatAll() {
  $('gMsgs').innerHTML = '<div class="sys">Chat with your opponent. Be nice!</div>';
  og.chat.forEach(addChat);
}
$('gChatForm').onsubmit = e => { e.preventDefault(); const t = $('gChatIn').value.trim(); if (t && og) sock.emit('chat:game', { id: og.id, text: t }); $('gChatIn').value = ''; };

// ---------- leaderboard ----------
async function renderLeaderboard() {
  const pv = $('pageView');
  pv.innerHTML = `<div class="page"><h1><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM17 6h3v2a3 3 0 01-3 3M7 6H4v2a3 3 0 003 3"/></svg>Leaderboard</h1>
    <div class="box"><div class="lbrow" style="cursor:default;color:var(--mut);font-size:12px;animation:none"><span>#</span><span>PLAYER</span><span class="el">RATING</span><span class="gm">GAMES</span></div><div id="lbList"><div class="empty">Loading...</div></div></div></div>`;
  try {
    const list = await (await fetch('/api/leaderboard')).json();
    if (page !== 'leaderboard') return;
    $('lbList').innerHTML = list.length ? '' : '<div class="empty">No rated games yet. Play one and be #1!</div>';
    list.forEach((u, i) => {
      const r = document.createElement('div'); r.className = 'lbrow' + (me && u.id === me.id ? ' me' : ''); r.style.animationDelay = Math.min(i, 15) * 30 + 'ms';
      r.innerHTML = `<span class="rk ${['g', 's', 'b'][i] || ''}">${i < 3 ? '♛' : ''} ${i + 1}</span><span style="display:flex;align-items:center;gap:10px"><span class="pav" style="width:30px;height:30px">${letterAv(u.name)}</span>${esc(u.name)}</span><span class="el">${u.elo}</span><span class="gm">${u.games}</span>`;
      r.onclick = () => location.hash = 'profile/' + encodeURIComponent(u.name);
      $('lbList').appendChild(r);
    });
  } catch (e) { $('lbList').innerHTML = '<div class="empty">Couldn\'t load the leaderboard.</div>'; }
}

// ---------- profile ----------
async function renderProfile(name) {
  const pv = $('pageView'); pv.innerHTML = '<div class="page"><div class="empty">Loading...</div></div>';
  let data;
  try { const r = await fetch('/api/profile/' + encodeURIComponent(name)); data = await r.json(); if (!r.ok) throw new Error(data.error); }
  catch (e) { pv.innerHTML = `<div class="page"><div class="box"><div class="empty">${esc(e.message || 'Not found')}</div></div></div>`; return; }
  if (page !== 'profile') return;
  const u = data.user, mine = me && me.id === u.id, isFriend = friends.friends.some(f => f.id === u.id);
  const joined = new Date(u.created).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  pv.innerHTML = `<div class="page"><div class="box"><div class="prof">
      <div class="bigav" style="overflow:hidden">${letterAv(u.name)}</div>
      <div><h2>${esc(u.name)} ${data.online ? '<span class="on" title="Online"></span>' : ''}</h2><p>Joined ${joined}${data.rank ? ' · Rank #' + data.rank : ''}</p></div>
      <div class="acts" id="profActs"></div></div>
      <div class="stats"><div><b>${u.elo}</b><small>Rating</small></div><div><b>${u.games}</b><small>Games</small></div><div><b style="color:var(--good)">${u.wins}</b><small>Wins</small></div><div><b style="color:var(--bad)">${u.losses}</b><small>Losses</small></div><div><b>${u.draws}</b><small>Draws</small></div></div></div>
    <div class="box"><div class="bh">Recent games</div><div id="profGames"></div></div></div>`;
  const acts = $('profActs');
  const btn = (label, fn, g) => { const b = document.createElement('button'); b.className = 'sbtn' + (g ? ' g' : ''); b.textContent = label; b.onclick = fn; acts.appendChild(b); };
  if (mine) btn('Log out', logout, true);
  else if (me && isFriend) { btn('Message', () => { dmWith = u.id; location.hash = 'friends'; }); btn('Challenge', () => sock.emit('challenge', { to: u.id, tc: tcOn }), true); }
  else if (me) btn('Add friend', () => { sock.emit('friend:add', { name: u.name }); });
  const gl = $('profGames');
  if (!data.recent.length) gl.innerHTML = '<div class="empty">No games yet.</div>';
  data.recent.forEach(g => {
    const col = g.w.id === u.id ? 'w' : 'b', opp = col === 'w' ? g.b : g.w, d = g[col].d;
    const res = g.result === '1/2-1/2' ? ['½', 'dr'] : (g.result === '1-0') === (col === 'w') ? ['W', 'w'] : ['L', 'l'];
    const row = document.createElement('div'); row.className = 'grow';
    row.innerHTML = `<span class="res ${res[1]}">${res[0]}</span><span>vs <a href="#profile/${encodeURIComponent(opp.name)}">${esc(opp.name)}</a> <small style="color:var(--mut)">(${opp.elo})</small> <small style="color:var(--mut)">${esc(g.how)}</small></span><span style="color:var(--mut)">${tcName(g.tc)}</span><span class="${d >= 0 ? 'w' : 'l'}" style="color:${d >= 0 ? 'var(--good)' : 'var(--bad)'}">${d >= 0 ? '+' : ''}${d}</span><span class="dt">${ago(g.ended)}</span>`;
    gl.appendChild(row);
  });
}

// ---------- friends + messages ----------
let dmWith = null; const dmCache = {};
function renderFriendsPage() {
  $('pageView').innerHTML = `<div class="page"><h1><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5z"/><circle cx="17" cy="9" r="2.8"/><path d="M17 13.2c3 0 5 2 5 5.3h-4.5c0-2-.6-3.8-2-5 .5-.2 1-.3 1.5-.3z"/></svg>Friends</h1>
    <div class="frgrid"><div class="box"><form class="addf" id="addF"><input id="addIn" placeholder="Add friend by username" maxlength="16" autocomplete="off"><button>Add</button></form><div id="frList"></div></div>
    <div class="box dmbox" id="dmBox"></div></div></div>`;
  $('addF').onsubmit = e => { e.preventDefault(); const n = $('addIn').value.trim(); if (n) sock?.emit('friend:add', { name: n }); $('addIn').value = ''; };
  renderFriendList(); renderThread();
  if (dmWith && !dmCache[dmWith]) sock?.emit('dm:history', { with: dmWith });
}
function renderFriendList() {
  const el = $('frList'); if (!el) return; el.innerHTML = '';
  const row = (f, acts, click) => {
    const r = document.createElement('div'); r.className = 'fr' + (f.id === dmWith ? ' on' : '');
    r.innerHTML = `<div class="pav">${letterAv(f.name)}<i class="${f.inGame ? 'game' : f.online ? 'on' : ''}"></i></div><div><b>${esc(f.name)}</b><small>${f.elo} · ${f.inGame ? 'Playing' : f.online ? 'Online' : 'Offline'}</small></div><div class="acts"></div>`;
    acts.forEach(([l, fn, g]) => { const b = document.createElement('button'); b.className = 'sbtn' + (g ? ' g' : ''); b.textContent = l; b.onclick = e => { e.stopPropagation(); fn(); }; r.querySelector('.acts').appendChild(b); });
    if (click) r.onclick = click; el.appendChild(r);
  };
  const sec = t => { const d = document.createElement('div'); d.className = 'sec'; d.textContent = t; el.appendChild(d); };
  if (friends.reqIn.length) { sec('Requests'); friends.reqIn.forEach(f => row(f, [['Accept', () => sock.emit('friend:accept', { id: f.id })], ['✕', () => sock.emit('friend:decline', { id: f.id }), 1]])); }
  if (friends.reqOut.length) { sec('Sent'); friends.reqOut.forEach(f => row(f, [['Cancel', () => sock.emit('friend:decline', { id: f.id }), 1]])); }
  sec('Friends (' + friends.friends.length + ')');
  if (!friends.friends.length) { const d = document.createElement('div'); d.className = 'empty'; d.textContent = 'No friends yet. Add someone by their username!'; el.appendChild(d); }
  [...friends.friends].sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name)).forEach(f =>
    row(f, f.online && !f.inGame ? [['Challenge', () => sock.emit('challenge', { to: f.id, tc: tcOn })]] : [], () => openDM(f.id)));
}
function openDM(id) { dmWith = id; renderFriendList(); renderThread(); if (!dmCache[id]) sock?.emit('dm:history', { with: id }); }
function renderThread() {
  const box = $('dmBox'); if (!box) return;
  const f = friends.friends.find(x => x.id === dmWith);
  if (!f) { box.innerHTML = '<div class="empty" style="margin:auto">Pick a friend to chat with</div>'; return; }
  box.innerHTML = `<div class="bh"><span class="pav" style="width:30px;height:30px">${letterAv(f.name)}</span>${esc(f.name)}<span style="margin-left:auto;display:flex;gap:6px" id="dmActs"></span></div>
    <div class="msgs" id="dmMsgs"></div><form class="chatin" id="dmForm"><input id="dmIn" maxlength="200" placeholder="Message ${esc(f.name)}..." autocomplete="off"><button>${ICON.send}</button></form>`;
  const acts = $('dmActs');
  [['Profile', () => location.hash = 'profile/' + encodeURIComponent(f.name), 1], ['Remove', () => { if (confirmRemove(f)) sock.emit('friend:remove', { id: f.id }); }, 1]].forEach(([l, fn, g]) => {
    const b = document.createElement('button'); b.className = 'sbtn' + (g ? ' g' : ''); b.textContent = l; b.onclick = fn; acts.appendChild(b);
  });
  $('dmForm').onsubmit = e => { e.preventDefault(); const t = $('dmIn').value.trim(); if (t) sock.emit('dm', { to: f.id, text: t }); $('dmIn').value = ''; };
  const list = dmCache[f.id];
  if (!list) $('dmMsgs').innerHTML = '<div class="sys" style="color:var(--mut)">Loading...</div>';
  else if (!list.length) $('dmMsgs').innerHTML = '<div style="color:var(--mut);margin:auto">Say hi 👋</div>';
  else list.forEach(addBubble);
}
let removeArmed = 0;
function confirmRemove(f) { if (Date.now() - removeArmed < 3000) return true; removeArmed = Date.now(); toast(`Tap Remove again to unfriend ${f.name}`); return false; }
function addBubble(d) {
  const el = $('dmMsgs'); if (!el) return;
  const b = document.createElement('div'); b.className = 'bub' + (d.from === me.id ? ' mine' : '');
  b.textContent = d.text; const s = document.createElement('small'); s.textContent = new Date(d.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); b.appendChild(s);
  el.appendChild(b); el.scrollTop = 1e9;
}
function onDM(d) {
  const other = d.from === me.id ? d.to : d.from;
  if (dmCache[other]) dmCache[other].push(d);
  if (page === 'friends' && dmWith === other) { if (dmCache[other]?.length === 1) renderThread(); else addBubble(d); }
  else if (d.from !== me.id) {
    const f = friends.friends.find(x => x.id === other);
    toast(`💬 ${f ? f.name : 'Friend'}: ${d.text}`, [['Reply', () => { dmWith = other; location.hash = 'friends'; if (page === 'friends') openDM(other); }, true]]);
  }
}

// ---------- settings ----------
function saveSet() { store.set('chess_set', settings); }
function syncSet() { [...$('themeSeg').children].forEach(b => b.classList.toggle('on', b.dataset.v === settings.theme)); $('tgHints').classList.toggle('on', settings.hints); $('tgAnim').classList.toggle('on', settings.anim); }
$('navSet').onclick = () => { syncSet(); $('setM').classList.add('show'); };
$('setClose').onclick = () => $('setM').classList.remove('show');
$('setM').onclick = e => { if (e.target.id === 'setM') $('setM').classList.remove('show'); };
$('themeSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; settings.theme = b.dataset.v; saveSet(); syncSet(); render(); };
$('tgHints').onclick = () => { settings.hints = !settings.hints; saveSet(); syncSet(); render(); };
$('tgAnim').onclick = () => { settings.anim = !settings.anim; saveSet(); syncSet(); };

// ---------- boot ----------
buildMenu(); renderMe(); render(); route();
if (typeof io === 'undefined') toast("Can't reach the server. Bots still work offline.");
else connect();
