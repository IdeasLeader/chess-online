'use strict';
// Chess Online client. Rules come from engine.js (start, legal, apply, inCheck, san, botMove, R, F).
const $ = id => document.getElementById(id);
const IMG = p => p + '.png';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const settings = Object.assign({ theme: 'green', hints: true, anim: true, sound: true }, store.get('chess_set', {}));
if (settings.theme === 'brown') settings.theme = 'wood';
if (settings.theme === 'slate') settings.theme = 'ice';

// ---------- data ----------
const BOTS = [
  { n: 'Pebble', p: 'P', c: '#8a8f99', d: 'Moves at random. Pure chaos.' },
  { n: 'Rookie', p: 'N', c: '#5aa83e', d: 'Grabs free pieces, blunders a lot.' },
  { n: 'Scout', p: 'B', c: '#3a8fd1', d: 'Thinks one move ahead.' },
  { n: 'Knight Rider', p: 'R', c: '#d9822b', d: 'Never hangs a piece.' },
  { n: 'Iron Queen', p: 'Q', c: '#d43f4a', d: 'Looks 4 moves deep.' }];
const PRESETS = [
  { g: 'Bullet', cat: 'bullet', list: [[60, 0], [60, 1], [120, 1]] },
  { g: 'Blitz', cat: 'blitz', list: [[180, 0], [180, 2], [300, 0]] },
  { g: 'Rapid', cat: 'rapid', list: [[600, 0], [900, 10], [1800, 0]] }];
const SKILLS = [['new', 'New to chess', 400], ['beginner', 'Beginner', 800], ['intermediate', 'Intermediate', 1200], ['advanced', 'Advanced', 1600]];
const TIPS = ['Tip: Control the center with your pawns and pieces.', 'Tip: Castle early to keep your king safe.', 'Tip: Knights on the rim are dim!', 'Tip: Before every move, check what your opponent is threatening.', 'Tip: Develop knights and bishops before moving your queen out.', 'Tip: Right-click squares to mark them, or drag with right-click to draw arrows.', 'Tip: Use the arrow keys to look back through the moves.'];
const normTc = t => (t == null ? null : typeof t === 'number' ? (t ? { base: t, inc: 0 } : null) : t);
const tcLabel = t => { t = normTc(t); if (!t) return 'No limit'; const b = t.base < 60 ? t.base + ' sec' : t.base / 60 + ' min'; return t.inc ? `${t.base < 60 ? t.base + 's' : t.base / 60} | ${t.inc}` : b; };
const tcCat = t => { t = normTc(t); if (!t) return 'none'; const est = t.base + 40 * t.inc; return est < 180 ? 'bullet' : est < 600 ? 'blitz' : 'rapid'; };
const catName = c => ({ bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', none: 'Casual' }[c]);
const sameTc = (a, b) => { a = normTc(a); b = normTc(b); return (!a && !b) || (a && b && a.base === b.base && a.inc === b.inc); };
const ICON = {
  bullet: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 3.5l5 5-9.6 9.6c-1.4 1.4-3.6 1.4-5 0s-1.4-3.6 0-5zM5 16l3 3-3.5 1.5z"/></svg>',
  blitz: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  rapid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>',
  none: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M7 9c-3 0-4 2-4 3s1 3 4 3c4 0 6-6 10-6 3 0 4 2 4 3s-1 3-4 3c-4 0-6-6-10-6z"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3"/></svg>',
  flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  half: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 010 18z" fill="currentColor"/></svg>',
  again: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 11-2.3-5.7M20 4v5h-5"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 20l18-8L3 4v6l12 2-12 2z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z"/></svg>',
};
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const letterAv = name => `<span style="display:grid;place-items:center;width:100%;height:100%;background:hsl(${hue(name)} 40% 38%);color:#fff;font-weight:900">${esc(String(name || '?')[0].toUpperCase())}</span>`;
const ago = ts => { const s = (Date.now() - ts) / 1000; return s < 60 ? 'just now' : s < 3600 ? (s / 60 | 0) + 'm ago' : s < 86400 ? (s / 3600 | 0) + 'h ago' : (s / 86400 | 0) + 'd ago'; };
const titleFor = elo => elo >= 2000 ? ['Master', '#f7c631'] : elo >= 1600 ? ['Expert', '#d58b45'] : elo >= 1200 ? ['Club player', '#81b64c'] : elo >= 800 ? ['Improver', '#3a8fd1'] : ['Newcomer', '#9e9c99'];

// ---------- state ----------
let token = store.get('chess_token', null), me = null, sock = null;
let friends = { friends: [], reqIn: [], reqOut: [] };
let tab = store.get('chess_tab', 'online'), tcOn = store.get('chess_tc2', { base: 180, inc: 2 }), tcBot = store.get('chess_tcBot', null), selBot = 3, side = 'w';
let mode = null;                 // null = menu, 'bot', 'online'
let S = start(), hist = [], sel = null, targets = [], last = null, flipped = false, hc = 'w', over = false, busy = false, gid = 0;
let times = { w: 0, b: 0 }, gameTc = null, pendingPromo = null, viewIdx = null;
let og = null, ogAt = 0, queueState = { searching: false }, page = 'play', chatUnread = 0, gtab = 'moves';
const marks = new Set(); let arrows = [];

// ---------- sound (made in the browser, no files) ----------
let AC = null;
function sfx(type) {
  if (!settings.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
    const t0 = AC.currentTime;
    const tone = (f, d, wave = 'sine', v = .15, delay = 0) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = wave; o.frequency.value = f; g.gain.setValueAtTime(v, t0 + delay); g.gain.exponentialRampToValueAtTime(.0008, t0 + delay + d); o.connect(g).connect(AC.destination); o.start(t0 + delay); o.stop(t0 + delay + d + .02); };
    const knock = (f, d, v, delay = 0) => {
      const n = AC.sampleRate * d | 0, buf = AC.createBuffer(1, n, AC.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
      const src = AC.createBufferSource(), bp = AC.createBiquadFilter(), g = AC.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2; g.gain.value = v; src.buffer = buf;
      src.connect(bp).connect(g).connect(AC.destination); src.start(t0 + delay);
    };
    ({
      move: () => { knock(1500, .07, 1.6); tone(180, .05, 'sine', .25); },
      capture: () => { knock(900, .1, 2.2); knock(2200, .05, 1, .02); tone(140, .07, 'sine', .3); },
      check: () => { knock(1500, .07, 1.4); tone(880, .1, 'triangle', .12, .02); tone(1320, .14, 'triangle', .1, .1); },
      castle: () => { knock(1500, .06, 1.4); knock(1300, .06, 1.4, .09); },
      start: () => { tone(523, .14, 'sine', .14); tone(659, .14, 'sine', .14, .1); tone(784, .3, 'sine', .14, .2); },
      end: () => { tone(784, .16, 'sine', .14); tone(659, .16, 'sine', .14, .12); tone(523, .36, 'sine', .14, .24); },
      low: () => tone(1046, .06, 'square', .04),
      notify: () => { tone(988, .1, 'sine', .12); tone(1319, .14, 'sine', .1, .09); },
    })[type]?.();
  } catch (e) {}
}
function moveSound(m, prev, next) { sfx(inCheck(next) ? 'check' : m.castle ? 'castle' : (prev.b[m.to] || m.ep) ? 'capture' : 'move'); }

// ---------- toasts + modals ----------
function toast(msg, actions, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 300); };
  if (actions) {
    const b = document.createElement('div'); b.className = 'tb';
    actions.forEach(([label, fn, primary]) => { const x = document.createElement('button'); x.textContent = label; if (primary) x.className = 'w'; x.onclick = () => { fn(); close(); }; b.appendChild(x); });
    t.appendChild(b);
  }
  $('toasts').appendChild(t); setTimeout(close, actions ? 30000 : 3500);
  return close;
}
// modal({ cls, html, buttons: [[label, fn, 'primary'|'secondary']], dismiss }) -> close()
function modal({ cls = '', html = '', buttons = [], dismiss = true, onClose }) {
  const wrap = document.createElement('div'); wrap.className = 'modal';
  const card = document.createElement('div'); card.className = 'card ' + cls; card.style.position = 'relative'; card.innerHTML = html;
  let closed = false;
  const close = () => { if (closed) return; closed = true; wrap.classList.add('out'); setTimeout(() => wrap.remove(), 200); onClose?.(); };
  if (buttons.length) {
    const f = document.createElement('div'); f.className = 'cf';
    buttons.forEach(([l, fn, kind = 'secondary']) => { const b = document.createElement('button'); b.className = kind; b.textContent = l; b.onclick = () => { if (fn?.() !== false) close(); }; f.appendChild(b); });
    card.appendChild(f);
  }
  if (dismiss) { const x = document.createElement('button'); x.className = 'x'; x.innerHTML = '&times;'; x.setAttribute('aria-label', 'Close'); x.onclick = close; card.appendChild(x); wrap.onclick = e => { if (e.target === wrap) close(); }; }
  wrap.appendChild(card); $('modals').appendChild(wrap);
  return Object.assign(close, { card });
}
const confirmBox = (icon, title, text, yes, onYes) => modal({ html: `<div class="ch"><div class="cicon">${icon}</div><h2>${esc(title)}</h2><p>${esc(text)}</p></div>`, buttons: [['Cancel'], [yes, onYes, 'primary']] });

// ---------- connection banner ----------
let connTimer = null;
function connBanner(text) {
  clearTimeout(connTimer);
  if (!text) { $('conn').hidden = true; return; }
  connTimer = setTimeout(() => { $('connTxt').textContent = text; $('conn').hidden = false; }, 350);
}

// ---------- accounts ----------
function openAuth(signup) {
  let isSignup = !!signup, level = 'beginner';
  const m = modal({
    html: `<form id="authForm"><div class="ch"><img src="wK.png" alt="" style="width:64px;height:64px"><h2 id="aT"></h2><p id="aS"></p></div><div class="cb">
      <input class="field" id="authName" placeholder="Username" autocomplete="username" maxlength="16">
      <input class="field" id="authPass" type="password" placeholder="Password" maxlength="100">
      <div id="lvlBox"><div class="lbl" style="margin:2px 0 8px">How good are you at chess?</div><div class="lvls" id="lvls"></div></div>
      <div class="err" id="authErr"></div>
      <button class="primary" id="authGo" style="width:100%;font-size:18px;padding:13px"></button>
      <span class="swap"><span id="swapTxt"></span> <a id="authSwap"></a></span></div></form>`,
  });
  const lv = $('lvls');
  SKILLS.forEach(([k, label, r]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.innerHTML = `<b>${label}</b><small>Start at ${r}</small>`; b.onclick = () => { level = k; sync(); }; lv.appendChild(b); });
  const sync = () => {
    $('aT').textContent = isSignup ? 'Join Chess' : 'Welcome back'; $('aS').textContent = isSignup ? 'Play people from around the world' : 'Log in to play rated games';
    $('authGo').textContent = isSignup ? 'Sign Up' : 'Log In'; $('swapTxt').textContent = isSignup ? 'Have an account?' : 'New here?'; $('authSwap').textContent = isSignup ? 'Log in' : 'Create an account';
    $('authPass').autocomplete = isSignup ? 'new-password' : 'current-password'; $('lvlBox').hidden = !isSignup;
    [...lv.children].forEach(b => b.classList.toggle('on', b.dataset.k === level));
  };
  $('authSwap').onclick = () => { isSignup = !isSignup; $('authErr').textContent = ''; sync(); };
  sync(); setTimeout(() => $('authName')?.focus(), 80);
  $('authForm').onsubmit = async e => {
    e.preventDefault(); $('authErr').textContent = ''; $('authGo').disabled = true;
    try {
      const r = await fetch('/api/' + (isSignup ? 'register' : 'login'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('authName').value.trim(), pass: $('authPass').value, level }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Something went wrong');
      token = j.token; store.set('chess_token', token); me = j.user;
      m(); connect(); renderMe(); route(); toast('Welcome, ' + me.name + '! Your rating: ' + me.elo); sfx('notify');
    } catch (err) { $('authErr').textContent = err.message === 'Failed to fetch' ? "Can't reach the server" : err.message; }
    if ($('authGo')) $('authGo').disabled = false;
  };
}
async function logout() {
  try { await fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }); } catch (e) {}
  token = null; me = null; store.set('chess_token', null); sock?.disconnect(); sock = null; connBanner(null);
  friends = { friends: [], reqIn: [], reqOut: [] }; syncFrDot();
  if (mode === 'online') { og = null; mode = null; goHome(true); }
  renderMe(); history.replaceState(null, '', location.pathname); route();
}

// ---------- server connection ----------
function connect() {
  if (!token || typeof io === 'undefined') return;
  sock?.disconnect();
  sock = io({ auth: { token } });
  connBanner('Connecting...');
  sock.on('connect', () => connBanner(null));
  sock.on('disconnect', () => connBanner('Reconnecting...'));
  sock.on('connect_error', e => {
    if (e.message === 'auth') { token = null; store.set('chess_token', null); me = null; sock.disconnect(); sock = null; connBanner(null); renderMe(); toast('Please log in again', null, true); }
    else connBanner('Reconnecting...');
  });
  sock.on('me', u => { const first = !me; me = u; renderMe(); if (first && page === 'play' && location.hash.length > 1) route(); });
  sock.on('friends', f => { friends = f; syncFrDot(); if (page === 'friends') renderFriendList(); });
  sock.on('queue', q => {
    const was = queueState.searching; queueState = q;
    if (q.searching) { if (mode !== 'online' || over) view('search'); if (!was) startSearchFx(); }
    else if ($('vSearch').classList.contains('show')) view(mode ? 'game' : 'setup');
  });
  sock.on('game', onGame);
  sock.on('chat:game', ({ id, msg }) => { if (og && og.id === id) { og.chat.push(msg); addChat(msg); if (gtab !== 'chat' && msg.from !== me?.name) { chatUnread++; $('chatDot').classList.add('on'); sfx('notify'); } } });
  sock.on('toast', t => toast(t.msg));
  sock.on('challenge', ({ from, tc }) => { sfx('notify'); toast(`${from.name} (${from.elo}) challenges you to ${tcLabel(tc)}`, [['Accept', () => sock.emit('challenge:accept', { from: from.id }), true], ['Decline', () => sock.emit('challenge:decline', { from: from.id })]]); });
  sock.on('dm', onDM);
  sock.on('dm:history', ({ with: w, msgs }) => { dmCache[w] = msgs; if (page === 'friends' && dmWith === w) renderThread(); });
}
const syncFrDot = () => { const n = friends.reqIn.length; $('frDot').textContent = n; $('frDot').classList.toggle('on', n > 0); };

// ---------- navigation ----------
function route() {
  const [p, arg] = decodeURIComponent(location.hash.slice(1)).split('/');
  page = ['leaderboard', 'friends', 'profile'].includes(p) ? p : 'play';
  if ((page === 'friends' || (page === 'profile' && !arg)) && !me) { page = 'play'; if (!token) openAuth(); }
  document.querySelectorAll('.nav[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === page));
  $('main').classList.toggle('page', page !== 'play');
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
  $('navMe').innerHTML = me ? `<span class="mini">${letterAv(me.name)}</span><span>${esc(me.name)}</span>` : ICON.user + '<span>Log In</span>';
  $('onlineMe').innerHTML = me
    ? `<div class="me-chip"><div class="pav">${letterAv(me.name)}</div><div><b>${esc(me.name)}</b><br><small style="color:${titleFor(me.elo)[1]}">${titleFor(me.elo)[0]}</small></div><div class="rt"><b>${me.elo}</b><small>${me.games} games</small></div></div>`
    : `<div class="hero"><img src="wN.png" alt=""><h2>Play Chess Online</h2><p>Play rated games against real people from around the world, climb the leaderboard and add friends.</p></div>`;
  syncPlayBtn(); bars();
}

// ---------- menu ----------
function buildTcPicker(btn, grid, get, setV, allowNone) {
  const draw = () => {
    const t = get(), c = tcCat(t);
    btn.innerHTML = `<span class="ic-${c}">${ICON[c]}</span>${esc(tcLabel(t))}<small style="color:var(--mut);font-weight:700">${catName(c)}</small>${ICON.chev}`;
    grid.innerHTML = '';
    PRESETS.forEach(g => {
      const box = document.createElement('div'); box.className = 'tcg';
      box.innerHTML = `<div class="gh"><span class="ic-${g.cat}">${ICON[g.cat]}</span>${g.g}</div>`;
      const row = document.createElement('div'); row.className = 'tcrow';
      g.list.forEach(([base, inc]) => { const v = { base, inc }, b = document.createElement('button'); b.className = 'tc' + (sameTc(v, t) ? ' on' : ''); b.textContent = tcLabel(v); b.onclick = () => { setV(v); close(); }; row.appendChild(b); });
      box.appendChild(row); grid.appendChild(box);
    });
    const row = document.createElement('div'); row.className = 'tcrow';
    const custom = document.createElement('button'); custom.className = 'tc'; custom.textContent = '⚙ Custom'; custom.onclick = () => customTc(get(), v => { setV(v); close(); });
    row.appendChild(custom);
    if (allowNone) { const n = document.createElement('button'); n.className = 'tc' + (!t ? ' on' : ''); n.textContent = '∞ No limit'; n.onclick = () => { setV(null); close(); }; row.appendChild(n); }
    grid.appendChild(row);
  };
  const close = () => { btn.classList.remove('open'); grid.classList.remove('open'); draw(); bars(); };
  btn.onclick = () => { const o = !grid.classList.contains('open'); btn.classList.toggle('open', o); grid.classList.toggle('open', o); };
  draw();
}
function customTc(cur, done) {
  const MINS = [0.5, 1, 2, 3, 4, 5, 7, 10, 15, 20, 25, 30, 45, 60];
  cur = normTc(cur) || { base: 300, inc: 0 };
  let mi = MINS.indexOf(cur.base / 60); if (mi < 0) mi = 5; let inc = cur.inc;
  const m = modal({
    html: `<div class="ch"><h2>Custom time</h2><p>Pick minutes per player and seconds added after each move</p></div><div class="cb">
      <div class="bigtc" id="ctLbl"></div>
      <div class="slider"><label>Minutes per side <b id="ctM"></b></label><input type="range" id="ctMin" min="0" max="${MINS.length - 1}" value="${mi}"></div>
      <div class="slider"><label>Increment in seconds <b id="ctI"></b></label><input type="range" id="ctInc" min="0" max="30" value="${inc}"></div></div>`,
    buttons: [['Cancel'], ['Use this', () => done({ base: MINS[mi] * 60, inc }), 'primary']],
  });
  const sync = () => { const v = { base: MINS[mi] * 60, inc }; $('ctM').textContent = MINS[mi] < 1 ? '30 sec' : MINS[mi]; $('ctI').textContent = inc; $('ctLbl').innerHTML = `<span class="ic-${tcCat(v)}">${ICON[tcCat(v)]}</span> ${esc(tcLabel(v))}`; };
  $('ctMin').oninput = e => { mi = +e.target.value; sync(); }; $('ctInc').oninput = e => { inc = +e.target.value; sync(); }; sync();
}
function buildMenu() {
  BOTS.forEach((b, i) => {
    const el = document.createElement('button'); el.className = 'bot' + (i === selBot ? ' on' : ''); el.style.setProperty('--c', b.c); el.style.animationDelay = i * 50 + 'ms';
    el.innerHTML = `<div class="pav"><img src="${IMG('b' + b.p)}" alt=""></div><span><b>${b.n}</b><small>${b.d}</small></span><span class="badge">LV ${i + 1}</span>`;
    el.onclick = () => { selBot = i; [...$('bots').children].forEach((x, j) => x.classList.toggle('on', j === i)); bars(); };
    $('bots').appendChild(el);
  });
  buildTcPicker($('tcPickOn'), $('tcGridOn'), () => tcOn, v => { tcOn = v; store.set('chess_tc2', v); }, false);
  buildTcPicker($('tcPickBot'), $('tcGridBot'), () => tcBot, v => { tcBot = v; store.set('chess_tcBot', v); }, true);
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
function syncPlayBtn() { $('playBtn').querySelector('span').textContent = tab === 'online' && !me ? 'Sign Up to Play' : tab === 'bots' ? 'Play Bot' : 'Play'; }
$('playBtn').onclick = () => {
  if (tab === 'bots') return startBot();
  if (!me) return openAuth(true);
  if (!sock || !sock.connected) return toast('Still connecting to the server, try again in a second');
  sock.emit('queue:join', { tc: tcOn });
};
$('cancelSearch').onclick = () => sock?.emit('queue:leave');
function view(v) { ['Setup', 'Search', 'Game'].forEach(n => $('v' + n).classList.toggle('show', v === n.toLowerCase())); }
let tipTimer = null;
function startSearchFx() {
  const t = queueState.tc, c = tcCat(t);
  $('searchTc').innerHTML = `<span class="ic-${c}">${ICON[c]}</span>${esc(tcLabel(t))} · Rated`;
  $('searchAv').innerHTML = me ? letterAv(me.name) : '';
  let i = Math.random() * TIPS.length | 0; const show = () => { const el = $('searchTip'); el.textContent = TIPS[i++ % TIPS.length]; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; };
  show(); clearInterval(tipTimer); tipTimer = setInterval(() => queueState.searching ? show() : clearInterval(tipTimer), 5000);
}
function goHome(force) {
  if (!force && mode === 'online' && og && og.status === 'playing') return toast('Finish or resign your game first');
  gid++; busy = false; status(null); mode = null; og = null; over = false; viewIdx = null;
  S = start(); hist = []; last = null; sel = null; targets = []; flipped = tab === 'bots' && side === 'b'; hidePromo(); clearMarks(false);
  closeGameModals(); document.title = 'Chess';
  view(queueState.searching ? 'search' : 'setup'); render(); renderMoves();
}

// ---------- player bars + clocks ----------
const fmt = t => { t = Math.max(0, t); if (t < 20) return (t | 0) + '.' + ((t * 10 | 0) % 10); const h = t / 3600 | 0, m = (t % 3600) / 60 | 0, s = t % 60 | 0; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const PV = { P: 1, N: 3, B: 3, R: 5, Q: 9 };
function caps(color, pos) {
  const other = color === 'w' ? 'b' : 'w', cnt = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, theirs = { P: 0, N: 0, B: 0, R: 0, Q: 0 }, mine = { P: 0, N: 0, B: 0, R: 0, Q: 0 };
  for (const p of pos.b) if (p && p[1] !== 'K') (p[0] === other ? theirs : mine)[p[1]]++;
  let html = '', mat = 0;
  for (const k of ['P', 'N', 'B', 'R', 'Q']) { const n = Math.max(0, cnt[k] - theirs[k]); for (let i = 0; i < n; i++) html += `<img src="${IMG(other + k)}" alt="">`; if (n) html += '<span class="gap"></span>'; mat += (mine[k] - theirs[k]) * PV[k]; }
  return html + (mat > 0 ? `<em>+${mat}</em>` : '');
}
function who(col) {
  if (mode === 'online') {
    const p = col === 'w' ? og.white : og.black, left = og.status === 'playing' ? og.dc[p.id] : undefined;
    return { id: p.id, av: letterAv(p.name), name: esc(p.name), elo: p.elo, dc: left != null ? Math.max(0, left - (performance.now() - ogAt)) : null, profile: p.name };
  }
  const youCol = mode === 'bot' ? hc : (tab === 'bots' && side === 'b' ? 'b' : 'w');
  if (col === youCol) return me ? { av: letterAv(me.name), name: esc(me.name), elo: me.elo, profile: me.name } : { av: `<img src="${IMG(col + 'K')}" alt="">`, name: 'You' };
  if (mode === 'bot' || tab === 'bots') { const lv = mode === 'bot' ? botLv : selBot, b = BOTS[lv]; return { av: `<img src="${IMG(col + b.p)}" alt="">`, bg: `color-mix(in srgb,${b.c} 35%,#2a2926)`, name: b.n, elo: 'LV ' + (lv + 1) }; }
  return { av: '<span style="font-size:22px;color:var(--mut)">?</span>', name: 'Opponent' };
}
const clockTc = () => normTc(mode === 'online' ? og.tc : mode === 'bot' ? gameTc : tab === 'online' ? tcOn : tcBot);
function clockVal(col) {
  if (mode === 'online') { const run = og.status === 'playing' && og.clockRuns && og.turn === col; return (og.times[col] - (run ? performance.now() - ogAt : 0)) / 1000; }
  if (mode === 'bot') return times[col];
  return clockTc()?.base || 0;
}
const clockOn = col => (mode === 'online' ? og.status === 'playing' && og.turn === col : mode === 'bot' && !over && S.turn === col);
function bars() {
  const pos = dispState().s;
  [['barT', flipped ? 'w' : 'b'], ['barB', flipped ? 'b' : 'w']].forEach(([id, col]) => {
    const el = $(id), w = who(col);
    const av = el.querySelector('.pav'); av.innerHTML = w.av; av.style.background = w.bg || '';
    const nm = el.querySelector('.who');
    nm.innerHTML = `<span class="nm">${w.name}</span>${w.elo != null ? `<small>(${w.elo})</small>` : ''}${w.dc != null ? `<span class="dc" data-dc="${col}">Disconnected ${Math.ceil(w.dc / 1000)}s</span>` : ''}`;
    nm.onclick = av.onclick = w.profile ? () => profileCard(w.profile) : null;
    el.querySelector('.caps').innerHTML = caps(col, pos);
    const ck = el.querySelector('.clock'); ck.dataset.c = col; ck.hidden = !clockTc();
  });
  tickClocks();
}
let lastLowTick = -1;
function tickClocks() {
  document.querySelectorAll('.clock').forEach(ck => {
    const c = ck.dataset.c; if (!c || ck.hidden) return;
    const v = clockVal(c); ck.querySelector('span').textContent = fmt(v);
    const on = clockOn(c), low = (mode === 'bot' || mode === 'online') && v < 20;
    ck.classList.toggle('on', on); ck.classList.toggle('low', low); ck.classList.toggle('dead', !!mode && v <= 0);
    if (on && low && c === hc && v > 0 && v < 10 && (v | 0) !== lastLowTick) { lastLowTick = v | 0; sfx('low'); }
  });
  if (mode === 'online' && og.status === 'playing') document.querySelectorAll('[data-dc]').forEach(el => {
    const p = el.dataset.dc === 'w' ? og.white : og.black, left = og.dc[p.id];
    if (left != null) el.textContent = 'Disconnected ' + Math.max(0, Math.ceil((left - (performance.now() - ogAt)) / 1000)) + 's';
  });
}
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
  if (mode === 'bot' && !over && gameTc && hist.length >= 1) { times[S.turn] -= dt; if (times[S.turn] <= 0) { times[S.turn] = 0; finishBot(S.turn === 'w' ? 'b' : 'w', 'on time'); } }
  tickClocks();
  if (mode === 'online' && og.status === 'playing' && og.firstMoveLeft != null) {
    const left = Math.max(0, (og.firstMoveLeft - (now - ogAt)) / 1000 | 0);
    status(og.turn === hc ? `Make your first move: ${left}s or the game is aborted` : `Waiting for opponent's first move: ${left}s`, false, og.turn === hc && left < 10);
  } else if (mode === 'online' && !busy) status(null);
  if (queueState.searching) { const s = Math.max(0, (Date.now() - (queueState.since || Date.now())) / 1000 | 0); $('searchTime').textContent = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); }
}, 100);
function status(text, dots = true, warn = false) {
  $('status').classList.toggle('off', !text); $('status').classList.toggle('warn', !!warn);
  if (text) { $('statusTxt').textContent = text; $('status').querySelector('.dots').style.display = dots ? '' : 'none'; }
}

// ---------- board ----------
function dispState() {
  if (viewIdx === null) return { s: S, last };
  const k = viewIdx; return { s: k + 1 < hist.length ? hist[k + 1].S : S, last: k >= 0 ? hist[k].m : null };
}
function tf(i) { const k = flipped ? 63 - i : i; return `translate(calc(var(--s)*${F(k)}),calc(var(--s)*${R(k)}))`; }
function render(anim) {
  const sq = $('sqs'), pc = $('pcs'); sq.innerHTML = ''; pc.innerHTML = ''; $('board').dataset.t = settings.theme;
  const { s: pos, last: lm } = dispState(), live = viewIdx === null;
  const chk = !!mode && inCheck(pos);
  $('board').classList.toggle('my-turn', live && myTurn());
  for (let k = 0; k < 64; k++) {
    const i = flipped ? 63 - k : k, p = pos.b[i], d = document.createElement('div');
    d.className = 'sq' + ((R(i) + F(i)) % 2 ? ' d' : ''); d.dataset.i = i;
    if (live && sel === i) d.classList.add('sel'); else if (lm && (i === lm.from || i === lm.to)) d.classList.add('last');
    if (chk && p === pos.turn + 'K') d.classList.add('chk');
    const t = live && settings.hints && targets.find(m => m.to === i); if (t) d.classList.add(p || t.ep ? 'cap' : 'mv');
    if (k % 8 === 0) d.innerHTML += `<span class="co" style="left:4%;top:4%">${8 - R(i)}</span>`;
    if (k >= 56) d.innerHTML += `<span class="co" style="right:5%;bottom:3%">${'abcdefgh'[F(i)]}</span>`;
    sq.appendChild(d);
    if (p) { const e = document.createElement('div'); e.className = 'pc'; e.dataset.i = i; e.style.transform = tf(i); e.innerHTML = `<img src="${IMG(p)}" alt="" draggable="false">`; pc.appendChild(e); }
  }
  drawMarks();
  if (anim && live) animate(anim);
  bars();
  if (mode === 'online') document.title = og.status === 'playing' && S.turn === hc ? '● Your turn · Chess' : 'Chess';
}
function animate({ m, prev, noSlide }) {
  const dur = RM || !settings.anim ? 0 : 200, ease = 'cubic-bezier(.2,.8,.2,1)';
  const mv = noSlide ? [] : [[m.from, m.to]]; if (m.castle === 'K') mv.push([m.to + 1, m.to - 1]); if (m.castle === 'Q') mv.push([m.to - 2, m.to + 1]);
  const capSq = m.ep ? m.to + (prev.turn === 'w' ? 8 : -8) : m.to, cap = prev.b[capSq];
  if (cap && dur) {
    const g = document.createElement('div'); g.className = 'pc'; g.style.transform = tf(capSq); g.innerHTML = `<img src="${IMG(cap)}" alt="">`; $('pcs').prepend(g);
    g.animate([{ opacity: 1 }, { opacity: 0, transform: tf(capSq) + ' scale(.6)' }], { duration: 220, delay: noSlide ? 0 : 120, easing: 'ease-in', fill: 'forwards' }).onfinish = () => g.remove();
  }
  for (const [a, b] of mv) {
    const el = $('pcs').querySelector(`[data-i="${b}"]`); if (!el) continue; el.style.zIndex = 5;
    if (dur) el.animate([{ transform: tf(a) }, { transform: tf(b) }], { duration: dur, easing: ease });
  }
  if (m.promo && dur) { const el = $('pcs').querySelector(`[data-i="${m.to}"]`); el?.firstChild.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 340, delay: noSlide ? 0 : dur }); }
}
const myTurn = () => (mode === 'bot' ? !over && !busy && S.turn === hc : mode === 'online' ? og.status === 'playing' && S.turn === hc : false);

// click, drag & drop, right-click marks
function sqAt(e) {
  const r = $('sqs').getBoundingClientRect(), s = r.width / 8;
  const f = Math.floor((e.clientX - r.left) / s), rk = Math.floor((e.clientY - r.top) / s);
  if (f < 0 || f > 7 || rk < 0 || rk > 7) return -1; const k = rk * 8 + f; return flipped ? 63 - k : k;
}
let drag = null, rdown = -1, hovSq = null;
const board = $('board');
board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('pointerdown', e => {
  AC?.state === 'suspended' && AC.resume();
  const i = sqAt(e); if (i < 0) return;
  if (e.button === 2) { rdown = i; return; }
  if (e.button !== 0) return;
  if (marks.size || arrows.length) clearMarks();
  if (viewIdx !== null) { goTo(null); return; }
  if (!myTurn() || pendingPromo) return;
  const t = sel !== null && targets.find(m => m.to === i);
  if (t) { commitMove(t, true); return; }
  const p = S.b[i];
  if (p && p[0] === S.turn) {
    const was = sel === i; sel = i; targets = legal(S).filter(m => m.from === i); render();
    drag = { i, el: $('pcs').querySelector(`[data-i="${i}"]`), was, moved: false, x0: e.clientX, y0: e.clientY };
    try { board.setPointerCapture(e.pointerId); } catch (_) {}
  } else if (sel !== null) { sel = null; targets = []; render(); }
});
board.addEventListener('pointermove', e => {
  if (!drag || !drag.el) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) return;
  drag.moved = true;
  const r = $('sqs').getBoundingClientRect(), s = r.width / 8;
  drag.el.classList.add('drag'); drag.el.style.transform = `translate(${e.clientX - r.left - s / 2}px,${e.clientY - r.top - s / 2}px)`;
  const j = sqAt(e); if (j !== hovSq) { hovSq = j; document.querySelectorAll('.sq.hov').forEach(x => x.classList.remove('hov')); if (j >= 0) document.querySelector(`.sq[data-i="${j}"]`)?.classList.add('hov'); }
});
board.addEventListener('pointerup', e => {
  if (e.button === 2) { const j = sqAt(e); if (rdown >= 0 && j >= 0) { if (j === rdown) toggleMark(j); else toggleArrow(rdown, j); } rdown = -1; return; }
  if (!drag) return; const d = drag; drag = null; hovSq = null;
  if (!d.moved) { if (d.was) { sel = null; targets = []; render(); } return; }
  const j = sqAt(e), t = targets.find(m => m.from === d.i && m.to === j);
  if (t) commitMove(t, false); else render();
});
board.addEventListener('pointercancel', () => { if (drag) { drag = null; render(); } });
function toggleMark(i) { marks.has(i) ? marks.delete(i) : marks.add(i); drawMarks(); }
function toggleArrow(a, b) { const k = arrows.findIndex(x => x[0] === a && x[1] === b); if (k >= 0) arrows.splice(k, 1); else arrows.push([a, b]); drawMarks(); }
function clearMarks(redraw = true) { marks.clear(); arrows = []; if (redraw) drawMarks(); }
function drawMarks() {
  const xy = i => { const k = flipped ? 63 - i : i; return [F(k) + .5, R(k) + .5]; };
  let h = '';
  for (const i of marks) { const [x, y] = xy(i); h += `<rect x="${x - .5}" y="${y - .5}" width="1" height="1" fill="rgba(235,64,52,.6)"/>`; }
  for (const [a, b] of arrows) {
    const [x1, y1] = xy(a), [x2, y2] = xy(b), L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    h += `<line x1="${x1 + ux * .3}" y1="${y1 + uy * .3}" x2="${x2 - ux * .35}" y2="${y2 - uy * .35}" stroke="rgba(255,170,0,.85)" stroke-width=".17" stroke-linecap="round" marker-end="url(#ah)"/>`;
  }
  $('mk').innerHTML = h;
}
function commitMove(m, slide) { if (m.promo) showPromo(m, slide); else doMove(m, slide); }
function doMove(m, slide = true) {
  const prev = S; hist.push({ S, last, m, san: san(S, m) }); S = apply(S, m); last = m; sel = null; targets = []; viewIdx = null;
  if (mode === 'bot' && gameTc && hist.length >= 2) times[prev.turn] += gameTc.inc;
  moveSound(m, prev, S);
  render({ m, prev, noSlide: !slide }); renderMoves();
  if (mode === 'online') { sock.emit('move', { id: og.id, from: m.from, to: m.to, pp: m.pp }); renderGameButtons(); }
  else { checkBotEnd(); renderGameButtons(); if (botsTurn()) botTurn(0); }
}
function showPromo(m, slide) {
  pendingPromo = m; const k = flipped ? 63 - m.to : m.to, col = F(k), down = R(k) === 0, pk = document.querySelector('#promo .pk');
  pk.style.left = `calc(var(--s)*${col})`; pk.style.top = down ? '0' : 'auto'; pk.style.bottom = down ? 'auto' : '0'; pk.innerHTML = '';
  const list = ['Q', 'N', 'R', 'B']; (down ? list : list.slice().reverse()).forEach(t => {
    const b = document.createElement('button'); b.title = t; b.innerHTML = `<img src="${IMG(S.turn + t)}" alt="">`;
    b.onclick = () => { hidePromo(); doMove({ ...m, pp: t }, slide); }; pk.appendChild(b);
  });
  $('promo').classList.add('show');
}
function hidePromo() { pendingPromo = null; $('promo').classList.remove('show'); }
document.querySelector('#promo .bg').onclick = () => { hidePromo(); sel = null; targets = []; render(); };

// ---------- move list + review ----------
function renderMoves() {
  const el = $('mlist'); el.innerHTML = '';
  if (!hist.length) { el.innerHTML = `<div class="empty">${mode ? 'Make the first move!' : ''}</div>`; return; }
  const cur = viewIdx === null ? hist.length - 1 : viewIdx;
  hist.forEach((h, k) => {
    if (k % 2 === 0) { const n = document.createElement('span'); n.className = 'mn'; n.textContent = (k / 2 + 1) + '.'; el.appendChild(n); }
    const s = document.createElement('span'); s.className = 'mv' + (k === cur ? ' cur' : ''); s.textContent = h.san; s.onclick = () => goTo(k); el.appendChild(s);
  });
  const res = mode === 'online' && og?.status === 'over' ? og.result : null;
  if (res && res !== 'aborted') { const r = document.createElement('div'); r.className = 'res'; r.textContent = res === '1/2-1/2' ? '½-½' : res; el.appendChild(r); }
  el.querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
  document.querySelector('.navbar').classList.toggle('review', viewIdx !== null);
}
function goTo(k) {
  if (k !== null) k = Math.max(-1, Math.min(hist.length - 1, k));
  viewIdx = k === null || k === hist.length - 1 ? null : k;
  if (viewIdx !== null) { sel = null; targets = []; hidePromo(); }
  render(); renderMoves();
}
document.querySelector('.navbar').onclick = e => {
  const n = e.target.closest('button')?.dataset.n; if (!n) return;
  const cur = viewIdx === null ? hist.length - 1 : viewIdx;
  goTo(n === 'first' ? -1 : n === 'prev' ? cur - 1 : n === 'next' ? cur + 1 : null);
};
addEventListener('keydown', e => {
  if (page !== 'play' || !mode || /INPUT|TEXTAREA/.test(document.activeElement?.tagName) || $('modals').children.length) return;
  const cur = viewIdx === null ? hist.length - 1 : viewIdx;
  if (e.key === 'ArrowLeft') goTo(cur - 1); else if (e.key === 'ArrowRight') goTo(cur + 1);
  else if (e.key === 'ArrowUp' || e.key === 'Home') goTo(-1); else if (e.key === 'ArrowDown' || e.key === 'End') goTo(null); else return;
  e.preventDefault();
});
$('gTabs').onclick = e => { const b = e.target.closest('button'); if (b) setGTab(b.dataset.t); };
function setGTab(t) {
  gtab = t; [...$('gTabs').children].forEach(b => b.classList.toggle('on', b.dataset.t === t));
  $('tMoves').hidden = t !== 'moves'; $('tChat').hidden = t !== 'chat';
  if (t === 'chat') { chatUnread = 0; $('chatDot').classList.remove('on'); $('gMsgs').scrollTop = 1e9; }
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
  mode = 'bot'; og = null; botLv = selBot; gameTc = normTc(tcBot); hc = side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side; flipped = hc === 'b';
  S = start(); hist = []; sel = null; targets = []; last = null; over = false; busy = false; gid++; viewIdx = null; times = { w: gameTc?.base || 0, b: gameTc?.base || 0 };
  hidePromo(); clearMarks(false); closeGameModals();
  const b = BOTS[botLv], c = tcCat(gameTc);
  $('gTitle').textContent = b.n; $('gSub').innerHTML = `<span class="ic-${c}">${ICON[c]}</span>${esc(tcLabel(gameTc))} · Level ${botLv + 1}`;
  $('gAv').innerHTML = `<img src="${IMG('b' + b.p)}" alt="">`; $('gAv').style.background = `color-mix(in srgb,${b.c} 35%,#2a2926)`;
  $('chatTab').hidden = true; setGTab('moves');
  view('game'); render(); renderMoves(); renderGameButtons(); sfx('start');
  if (botsTurn()) botTurn(600);
}
function botTurn(delay) {
  busy = true; status(BOTS[botLv].n + ' is thinking...'); const id = gid, t0 = performance.now() + delay;
  const done = m => setTimeout(() => { if (id !== gid || over) return; busy = false; status(null); if (m) doMove(m); }, Math.max(0, t0 + 450 - performance.now()));
  setTimeout(() => {
    if (id !== gid) return;
    if (worker) { worker.onmessage = e => { if (e.data.id === id) done(e.data.m); }; worker.postMessage({ s: S, lv: botLv, id }); }
    else done(botMove(S, botLv));
  }, delay);
}
function checkBotEnd() { if (legal(S).length) return; if (inCheck(S)) finishBot(S.turn === 'w' ? 'b' : 'w', 'by checkmate'); else finishBot(null, 'by stalemate'); }
function finishBot(winner, how) {
  over = true; busy = false; gid++; status(null); render(); renderGameButtons(); sfx('end');
  const b = BOTS[botLv], meP = { av: me ? letterAv(me.name) : `<img src="${IMG(hc + 'K')}" alt="">`, name: me ? me.name : 'You', sub: me ? me.elo : '' };
  const botP = { av: `<img src="${IMG((hc === 'w' ? 'b' : 'w') + b.p)}" alt="">`, bg: `color-mix(in srgb,${b.c} 35%,#2a2926)`, name: b.n, sub: 'Level ' + (botLv + 1) };
  endScreen(winner, how, hc === 'w' ? meP : botP, hc === 'w' ? botP : meP, '', [['Play Again', startBot, 'primary'], ['Home', () => goHome()]]);
}
function renderGameButtons() {
  if (mode === 'bot') return gameButtons([
    ['undo', 'Takeback', botUndo, { off: busy || !hist.length }], ['flip', 'Flip', flip],
    ['flag', 'Resign', () => confirmBox('🏳️', 'Resign?', `Give the win to ${BOTS[botLv].n}?`, 'Resign', () => finishBot(hc === 'w' ? 'b' : 'w', 'by resignation')), { off: over }],
    ['plus', 'New', startBot]]);
  if (mode !== 'online') return;
  if (og.status === 'playing') {
    const mine = og.drawOffer === hc, early = og.moves.length < 2;
    gameButtons([
      ['half', mine ? 'Offered' : 'Draw', () => confirmBox('½', 'Offer a draw?', 'Your opponent can accept or decline.', 'Offer Draw', () => sock.emit('draw:offer', { id: og.id })), { off: mine || early }],
      ['flag', early ? 'Abort' : 'Resign', () => early
        ? confirmBox('✋', 'Abort game?', 'No rating change before both players move.', 'Abort', () => sock.emit('resign', { id: og.id }))
        : confirmBox('🏳️', 'Resign?', 'Are you sure? You will lose this game and rating points.', 'Resign', () => sock.emit('resign', { id: og.id }))],
      ['flip', 'Flip', flip]]);
  } else {
    const opp = hc === 'w' ? 'b' : 'w', label = og.rematch === hc ? 'Sent...' : og.rematch === opp ? 'Accept Rematch' : 'Rematch';
    gameButtons([['again', label, () => sock.emit('rematch', { id: og.id }), { off: og.rematch === hc, hi: og.rematch === opp }],
      ['plus', 'New ' + tcLabel(og.tc), () => sock.emit('queue:join', { tc: og.tc })], ['flip', 'Flip', flip], ['home', 'Home', () => goHome()]]);
  }
}
function botUndo() {
  if (busy || !hist.length) return; closeGameModals(); hidePromo();
  let h = hist.pop(); while (hist.length && h.S.turn !== hc) h = hist.pop();
  S = h.S; last = h.last; sel = null; targets = []; over = false; viewIdx = null; render(); renderMoves(); renderGameButtons(); if (botsTurn()) botTurn(300);
}

// ---------- online games ----------
let drawModal = null, rematchModal = null, endModal = null;
function closeGameModals() { [drawModal, rematchModal, endModal].forEach(m => m?.()); drawModal = rematchModal = endModal = null; }
function findMove(s, mv) { const m = legal(s).find(x => x.from === mv.from && x.to === mv.to); if (m && m.promo) m.pp = mv.pp || 'Q'; return m; }
function rebuild(moves) {
  S = start(); hist = []; last = null;
  for (const mv of moves) { const m = findMove(S, mv); if (!m) break; hist.push({ S, last, m, san: mv.san }); S = apply(S, m); last = m; }
}
const sameMoves = list => list.every((mv, i) => hist[i] && hist[i].m.from === mv.from && hist[i].m.to === mv.to);
function onGame(v) {
  const prev = og && og.id === v.id ? og : null, isNew = !prev;
  if (isNew && mode === 'bot' && !over) gid++;
  og = v; ogAt = performance.now();
  let anim = null;
  if (isNew) {
    mode = 'online'; busy = false; over = false; viewIdx = null; hc = v.white.id === me?.id ? 'w' : 'b'; flipped = hc === 'b'; sel = null; targets = [];
    hidePromo(); clearMarks(false); closeGameModals(); status(null); chatUnread = 0; $('chatDot').classList.remove('on');
    if (page !== 'play') { history.replaceState(null, '', location.pathname); route(); }
    view('game'); rebuild(v.moves);
    const o = hc === 'w' ? v.black : v.white, c = tcCat(v.tc);
    $('gTitle').textContent = o.name + ' (' + o.elo + ')'; $('gSub').innerHTML = `<span class="ic-${c}">${ICON[c]}</span>${esc(tcLabel(v.tc))} · Rated ${catName(c)}`;
    $('gAv').innerHTML = letterAv(o.name); $('gAv').style.background = '';
    $('chatTab').hidden = false; setGTab('moves'); renderChatAll();
    if (v.status === 'playing') { sfx('start'); if (!v.moves.length) toast(`Game on! You play ${hc === 'w' ? 'White' : 'Black'} vs ${o.name}`); }
  } else if (v.moves.length === hist.length && sameMoves(v.moves)) {
    // our own move, already shown
  } else if (v.moves.length === hist.length + 1 && sameMoves(v.moves.slice(0, -1))) {
    const mv = v.moves[v.moves.length - 1], before = S, m = findMove(S, mv);
    if (m) { hist.push({ S, last, m, san: mv.san }); S = apply(S, m); last = m; anim = { m, prev: before }; moveSound(m, before, S); } else rebuild(v.moves);
  } else rebuild(v.moves);
  over = v.status !== 'playing';
  if (over || S.turn !== hc) { sel = null; targets = []; if (over) hidePromo(); }
  render(anim); renderMoves(); renderGameButtons();
  const opp = hc === 'w' ? 'b' : 'w';
  // opponent disconnect notices
  const oid = (hc === 'w' ? v.black : v.white).id, oname = (hc === 'w' ? v.black : v.white).name;
  if (prev && v.status === 'playing') {
    if (v.dc[oid] != null && prev.dc[oid] == null) toast(`${oname} disconnected. They lose if they don't return in 60s.`, null, true);
    if (v.dc[oid] == null && prev.dc[oid] != null) toast(`${oname} reconnected`);
  }
  // draw offer popup
  const offered = v.status === 'playing' && v.drawOffer === opp;
  if (offered && !drawModal) {
    sfx('notify');
    drawModal = modal({ html: `<div class="ch"><div class="cicon">½</div><h2>Draw offered</h2><p>${esc(oname)} offers a draw</p></div>`, dismiss: false,
      buttons: [['Decline', () => sock.emit('draw:decline', { id: v.id })], ['Accept', () => sock.emit('draw:accept', { id: v.id }), 'primary']], onClose: () => { drawModal = null; } });
  } else if (!offered && drawModal) drawModal();
  // game over
  if (prev && prev.status === 'playing' && v.status === 'over') showOnlineEnd(v);
  // rematch request popup
  if (v.status === 'over' && v.rematch === opp && prev?.rematch !== opp) {
    sfx('notify'); endModal?.();
    rematchModal = modal({ html: `<div class="ch"><div class="cicon">${ICON.again}</div><h2>Rematch?</h2><p>${esc(oname)} wants a rematch</p></div>`,
      buttons: [['Decline'], ['Accept', () => sock.emit('rematch', { id: v.id }), 'primary']], onClose: () => { rematchModal = null; } });
  }
}
function showOnlineEnd(v) {
  sfx('end'); drawModal?.();
  if (v.result === 'aborted') { endModal = modal({ html: `<div class="ch"><div class="cicon">✋</div><h2>Game Aborted</h2><p>No rating change</p></div>`, buttons: [['Home', () => goHome()], ['New Game', () => sock.emit('queue:join', { tc: v.tc }), 'primary']], onClose: () => { endModal = null; } }); return; }
  const d = v.eloChange ? v.eloChange[hc] : 0, before = (hc === 'w' ? v.white : v.black).elo;
  if (me) { me.elo = before + d; me.games++; renderMe(); }
  const P = p => ({ av: letterAv(p.name), name: p.name, sub: p.elo + (v.eloChange ? ` (${v.eloChange[p === v.white ? 'w' : 'b'] >= 0 ? '+' : ''}${v.eloChange[p === v.white ? 'w' : 'b']})` : '') });
  endScreen(v.winner, v.how, P(v.white), P(v.black),
    `<div class="elo">Rating <span class="${d >= 0 ? 'up' : 'dn'}">${before + d}</span> <span class="${d >= 0 ? 'up' : 'dn'}" style="font-size:15px">${d >= 0 ? '+' : ''}${d}</span></div>`,
    [['Rematch', () => sock.emit('rematch', { id: v.id }), 'primary'], ['New ' + tcLabel(v.tc), () => sock.emit('queue:join', { tc: v.tc })], ['Home', () => goHome()]]);
}
function endScreen(winner, how, W, B, extra, buttons) {
  const res = winner === null ? 'draw' : winner === hc ? 'win' : 'loss';
  const title = res === 'win' ? 'You Won!' : res === 'loss' ? (winner === 'w' ? 'White' : 'Black') + ' Won' : 'Draw';
  const p = (x, col) => `<div class="p ${winner === col ? 'win' : ''}"><div class="pav" style="${x.bg ? 'background:' + x.bg : ''}">${x.av}</div><b>${esc(x.name)}</b><small>${esc(x.sub)}</small></div>`;
  const score = winner === 'w' ? '1 - 0' : winner === 'b' ? '0 - 1' : '½ - ½';
  setTimeout(() => {
    endModal?.();
    endModal = modal({ cls: 'endcard ' + res, html: `<div class="banner"><h2>${res === 'win' ? '🏆 ' : ''}${title}</h2><p>${esc(how)}</p></div>
      <div class="vs">${p(W, 'w')}<div class="score">${score}</div>${p(B, 'b')}</div>${extra}`, buttons, onClose: () => { endModal = null; } });
  }, 600);
}
function addChat(m) {
  const d = document.createElement('div'); if (m.from === me?.name) d.className = 'me';
  const b = document.createElement('b'); b.textContent = m.from + ':';
  d.append(b, document.createTextNode(' ' + m.text)); $('gMsgs').appendChild(d); $('gMsgs').scrollTop = 1e9;
}
function renderChatAll() { $('gMsgs').innerHTML = '<div class="sys">Chat with your opponent. Be nice!</div>'; og.chat.forEach(addChat); }
$('gChatForm').onsubmit = e => { e.preventDefault(); const t = $('gChatIn').value.trim(); if (t && og) sock.emit('chat:game', { id: og.id, text: t }); $('gChatIn').value = ''; };

// ---------- profile popup ----------
async function fetchProfile(name) { const r = await fetch('/api/profile/' + encodeURIComponent(name)); const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Not found'); return d; }
function gameRow(g, u) {
  const col = g.w.id === u.id ? 'w' : 'b', opp = col === 'w' ? g.b : g.w, d = g[col].d;
  const res = g.result === '1/2-1/2' ? ['½', 'dr'] : (g.result === '1-0') === (col === 'w') ? ['W', 'w'] : ['L', 'l'];
  return { res, opp, d, col };
}
async function profileCard(name) {
  const m = modal({ html: `<div class="cb" style="padding:40px;text-align:center"><span class="spin"></span></div>` });
  try {
    const data = await fetchProfile(name), u = data.user, [tt, tc] = titleFor(u.elo), mine = me && me.id === u.id, isFriend = friends.friends.some(f => f.id === u.id);
    const total = u.wins + u.losses + u.draws || 1;
    m.card.innerHTML = `<div class="prof" style="padding:20px"><div class="bigav" style="width:72px;height:72px;font-size:32px">${letterAv(u.name)}</div><div><h2 style="font-size:22px">${esc(u.name)} ${data.online ? '<span class="ondot"></span>' : ''}</h2><span class="title" style="color:${tc}">${tt}</span></div></div>
      <div class="stats" style="grid-template-columns:repeat(4,1fr)"><div><b>${u.elo}</b><small>Rating</small></div><div><b>${u.peak || u.elo}</b><small>Best</small></div><div><b>${u.games}</b><small>Games</small></div><div><b>${data.rank ? '#' + data.rank : '-'}</b><small>Rank</small></div></div>
      <div class="wl" style="margin-top:14px"><i style="width:${u.wins / total * 100}%;background:var(--green)"></i><i style="width:${u.draws / total * 100}%;background:#6b6865"></i><i style="width:${u.losses / total * 100}%;background:var(--red)"></i></div>
      <div style="display:flex;justify-content:space-around;font-weight:800;font-size:13px;margin:-8px 0 6px"><span class="up">${u.wins} W</span><span style="color:var(--mut)">${u.draws} D</span><span class="dn">${u.losses} L</span></div>
      <div class="cb mini-games" id="pcGames"></div><div class="cf" id="pcActs"></div>`;
    const x = document.createElement('button'); x.className = 'x'; x.innerHTML = '&times;'; x.onclick = m; m.card.appendChild(x);
    const gl = $('pcGames');
    if (!data.recent.length) gl.innerHTML = '<div class="empty" style="padding:14px">No games yet</div>';
    data.recent.slice(0, 5).forEach(g => { const { res, opp, d } = gameRow(g, u); const r = document.createElement('div'); r.className = 'grow'; r.innerHTML = `<span class="res ${res[1]}">${res[0]}</span><span>vs ${esc(opp.name)} <small>(${opp.elo})</small></span><span class="${d >= 0 ? 'up' : 'dn'}">${d >= 0 ? '+' : ''}${d}</span>`; gl.appendChild(r); });
    const acts = $('pcActs'), btn = (l, fn, k = 'secondary') => { const b = document.createElement('button'); b.className = k; b.textContent = l; b.onclick = fn; acts.appendChild(b); };
    btn('Full Profile', () => { m(); location.hash = 'profile/' + encodeURIComponent(u.name); });
    if (me && !mine && !isFriend) btn('Add Friend', () => { sock?.emit('friend:add', { name: u.name }); m(); }, 'primary');
  } catch (e) { m.card.innerHTML = `<div class="ch" style="padding:30px"><h2>${esc(e.message)}</h2></div>`; }
}

// ---------- leaderboard ----------
async function renderLeaderboard() {
  const pv = $('pageView');
  pv.innerHTML = `<div class="page"><h1><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM17 6h3v2a3 3 0 01-3 3M7 6H4v2a3 3 0 003 3"/></svg>Leaderboard</h1>
    <div class="podium" id="podium"></div>
    <div class="box"><div class="lbhead"><span>RANK</span><span>PLAYER</span><span style="text-align:right">RATING</span><span style="text-align:right">GAMES</span></div><div id="lbList"><div class="empty"><span class="spin"></span></div></div></div></div>`;
  try {
    const list = await (await fetch('/api/leaderboard')).json();
    if (page !== 'leaderboard') return;
    const go = u => () => location.hash = 'profile/' + encodeURIComponent(u.name);
    const pod = $('podium');
    [[1, '🥈', 'p2'], [0, '🥇', 'p1'], [2, '🥉', 'p3']].forEach(([i, medal, cls], n) => {
      const u = list[i]; if (!u) return;
      const d = document.createElement('div'); d.className = 'pod ' + cls; d.style.animationDelay = n * 80 + 'ms';
      d.innerHTML = `<div class="medal">${medal}</div><div class="pav">${letterAv(u.name)}</div><b>${esc(u.name)}</b><span>${u.elo}</span>`; d.onclick = go(u); pod.appendChild(d);
    });
    $('lbList').innerHTML = list.length ? '' : '<div class="empty">No rated games yet. Play one and be #1!</div>';
    list.forEach((u, i) => {
      const r = document.createElement('div'); r.className = 'lbrow' + (me && u.id === me.id ? ' me' : ''); r.style.animationDelay = Math.min(i, 15) * 30 + 'ms';
      r.innerHTML = `<span class="rk ${['g', 's', 'b'][i] || ''}">#${i + 1}</span><span style="display:flex;align-items:center;gap:10px"><span class="pav" style="width:32px;height:32px;font-size:15px">${letterAv(u.name)}</span>${esc(u.name)}</span><span class="el">${u.elo}</span><span class="gm">${u.games}</span>`;
      r.onclick = go(u); $('lbList').appendChild(r);
    });
  } catch (e) { $('lbList').innerHTML = '<div class="empty">Couldn\'t load the leaderboard.</div>'; }
}

// ---------- profile page ----------
async function renderProfile(name) {
  const pv = $('pageView'); pv.innerHTML = '<div class="page"><div class="empty"><span class="spin"></span></div></div>';
  let data;
  try { data = await fetchProfile(name); } catch (e) { pv.innerHTML = `<div class="page"><div class="box"><div class="empty">${esc(e.message)}</div></div></div>`; return; }
  if (page !== 'profile') return;
  const u = data.user, mine = me && me.id === u.id, isFriend = friends.friends.some(f => f.id === u.id), [tt, tc] = titleFor(u.elo);
  const joined = new Date(u.created).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }), total = u.wins + u.losses + u.draws;
  pv.innerHTML = `<div class="page"><div class="box"><div class="prof">
      <div class="bigav">${letterAv(u.name)}</div>
      <div><h2>${esc(u.name)} ${data.online ? '<span class="ondot" title="Online"></span>' : ''}</h2><p>Joined ${joined}${data.rank ? ' · Rank #' + data.rank : ''}</p><span class="title" style="color:${tc}">${tt}</span></div>
      <div class="acts" id="profActs"></div></div>
      <div class="stats"><div><b>${u.elo}</b><small>Rating</small></div><div><b>${u.peak || u.elo}</b><small>Best</small></div><div><b>${u.games}</b><small>Games</small></div><div><b class="up">${u.wins}</b><small>Wins</small></div><div><b class="dn">${u.losses}</b><small>Losses</small></div><div><b>${u.draws}</b><small>Draws</small></div></div>
      ${total ? `<div class="wl"><i style="width:${u.wins / total * 100}%;background:var(--green)"></i><i style="width:${u.draws / total * 100}%;background:#6b6865"></i><i style="width:${u.losses / total * 100}%;background:var(--red)"></i></div>` : ''}</div>
    <div class="box"><div class="bh">Recent games</div><div id="profGames"></div></div></div>`;
  const acts = $('profActs'), btn = (label, fn, g) => { const b = document.createElement('button'); b.className = 'sbtn' + (g ? ' g' : ''); b.textContent = label; b.onclick = fn; acts.appendChild(b); };
  if (mine) btn('Log Out', logout, true);
  else if (me && isFriend) { btn('Message', () => { dmWith = u.id; location.hash = 'friends'; }, true); btn('Challenge ' + tcLabel(tcOn), () => sock.emit('challenge', { to: u.id, tc: tcOn })); }
  else if (me) btn('Add Friend', () => sock.emit('friend:add', { name: u.name }));
  const gl = $('profGames');
  if (!data.recent.length) gl.innerHTML = '<div class="empty">No games yet.</div>';
  data.recent.forEach(g => {
    const { res, opp, d } = gameRow(g, u), c = tcCat(g.tc);
    const row = document.createElement('div'); row.className = 'grow';
    row.innerHTML = `<span class="res ${res[1]}">${res[0]}</span><span>vs <a href="#profile/${encodeURIComponent(opp.name)}">${esc(opp.name)}</a> <small>(${opp.elo}) · ${esc(g.how)}</small></span><span class="ic-${c}" style="display:flex;align-items:center;gap:4px;font-size:13px">${ICON[c].replace('<svg', '<svg style="width:15px;height:15px"')}${esc(tcLabel(g.tc))}</span><span class="${d >= 0 ? 'up' : 'dn'}">${d >= 0 ? '+' : ''}${d}</span><span class="dt">${ago(g.ended)}</span>`;
    gl.appendChild(row);
  });
}

// ---------- friends + messages ----------
let dmWith = null; const dmCache = {};
function renderFriendsPage() {
  $('pageView').innerHTML = `<div class="page"><h1><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5z"/><circle cx="17" cy="9" r="2.8"/><path d="M17 13.2c3 0 5 2 5 5.3h-4.5c0-2-.6-3.8-2-5 .5-.2 1-.3 1.5-.3z"/></svg>Friends</h1>
    <div class="frgrid"><div class="box"><form class="addf" id="addF"><input id="addIn" placeholder="Add friend by username" maxlength="16" autocomplete="off"><button class="sbtn">Add</button></form><div id="frList"></div></div>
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
  if (friends.reqIn.length) { sec('Friend requests'); friends.reqIn.forEach(f => row(f, [['Accept', () => sock.emit('friend:accept', { id: f.id })], ['✕', () => sock.emit('friend:decline', { id: f.id }), 1]])); }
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
  if (!f) { box.innerHTML = '<div class="empty" style="margin:auto">💬<br>Pick a friend to chat with</div>'; return; }
  box.innerHTML = `<div class="bh"><span class="pav" style="width:32px;height:32px;font-size:15px">${letterAv(f.name)}</span>${esc(f.name)}<span style="margin-left:auto;display:flex;gap:6px" id="dmActs"></span></div>
    <div class="msgs" id="dmMsgs"></div><form class="chatin" id="dmForm"><input id="dmIn" maxlength="200" placeholder="Message ${esc(f.name)}..." autocomplete="off"><button>${ICON.send}</button></form>`;
  const acts = $('dmActs');
  [['Profile', () => profileCard(f.name), 1], ['Remove', () => confirmBox('👋', 'Remove friend?', `Remove ${f.name} from your friends?`, 'Remove', () => sock.emit('friend:remove', { id: f.id })), 1]].forEach(([l, fn, g]) => {
    const b = document.createElement('button'); b.className = 'sbtn' + (g ? ' g' : ''); b.textContent = l; b.onclick = fn; acts.appendChild(b);
  });
  $('dmForm').onsubmit = e => { e.preventDefault(); const t = $('dmIn').value.trim(); if (t) sock.emit('dm', { to: f.id, text: t }); $('dmIn').value = ''; };
  const list = dmCache[f.id];
  if (!list) $('dmMsgs').innerHTML = '<div style="margin:auto"><span class="spin"></span></div>';
  else if (!list.length) $('dmMsgs').innerHTML = '<div style="color:var(--mut);margin:auto;font-weight:700">Say hi 👋</div>';
  else list.forEach(addBubble);
}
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
    const f = friends.friends.find(x => x.id === other); sfx('notify');
    toast(`💬 ${f ? f.name : 'Friend'}: ${d.text}`, [['Reply', () => { dmWith = other; location.hash = 'friends'; if (page === 'friends') openDM(other); }, true]]);
  }
}

// ---------- settings ----------
const THEMES = [['green', '#ebecd0', '#739552'], ['wood', '#f0d9b5', '#b58863'], ['ice', '#dee3e6', '#8ca2ad'], ['purple', '#efefef', '#8877b7']];
$('navSet').onclick = () => {
  const m = modal({
    html: `<div class="ch"><h2>Settings</h2></div><div class="cb">
      <div class="srow">Board<div class="themes" id="themes"></div></div>
      <div class="srow">Show legal moves<button class="tg" data-k="hints"></button></div>
      <div class="srow">Piece animations<button class="tg" data-k="anim"></button></div>
      <div class="srow">Sounds<button class="tg" data-k="sound"></button></div></div>`,
    buttons: [['Done', null, 'primary']],
  });
  const sync = () => { m.card.querySelectorAll('.tg').forEach(t => t.classList.toggle('on', !!settings[t.dataset.k])); [...$('themes').children].forEach(b => b.classList.toggle('on', b.dataset.v === settings.theme)); };
  THEMES.forEach(([k, a, b]) => { const x = document.createElement('button'); x.dataset.v = k; x.title = k; x.innerHTML = `<i style="background:${a}"></i><i style="background:${b}"></i><i style="background:${b}"></i><i style="background:${a}"></i>`; x.onclick = () => { settings.theme = k; save(); }; $('themes').appendChild(x); });
  m.card.querySelectorAll('.tg').forEach(t => t.onclick = () => { settings[t.dataset.k] = !settings[t.dataset.k]; save(); if (t.dataset.k === 'sound' && settings.sound) sfx('move'); });
  const save = () => { store.set('chess_set', settings); sync(); render(); };
  sync();
};

// ---------- boot ----------
buildMenu(); renderMe(); render(); renderMoves(); route();
if (typeof io === 'undefined') toast("Can't reach the server. Bots still work offline.", null, true);
else connect();
