// Chess Online server: accounts, matchmaking, live games, Elo, friends, chat, leaderboard.
// The server checks every move and runs the clocks, so players can't cheat by editing the page.
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { Server } = require('socket.io');
const E = require('./engine.js');
const { createStore } = require('./store');

const PORT = process.env.PORT || 3000;
// time control = { base: seconds, inc: seconds added after each move }
const validTc = t => {
  const base = Number(t?.base), inc = Number(t?.inc ?? 0);
  return Number.isInteger(base) && base >= 30 && base <= 3600 && Number.isInteger(inc) && inc >= 0 && inc <= 60 ? { base, inc } : null;
};
const tcKey = t => t.base + '+' + t.inc;
// new players pick their level when signing up, like chess.com
const LEVELS = { new: 400, beginner: 800, intermediate: 1200, advanced: 1600 };
const FIRST_MOVE_MS = 30000;                    // abort if a first move takes longer
const DISCONNECT_MS = 60000;                    // lose if gone this long mid-game

(async () => {
  const store = await createStore();
  const users = store.mem.users;                // id -> user
  const nameIdx = new Map();                    // lowercase name -> id
  for (const u of users.values()) nameIdx.set(u.nameLower, u.id);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10kb' }));
  // only these files are sent to browsers (server code and data stay private)
  const PUBLIC = new Set(['index.html', 'style.css', 'app.js', 'engine.js', 'bot-worker.js',
    ...['w', 'b'].flatMap(c => ['K', 'Q', 'R', 'B', 'N', 'P'].map(p => c + p + '.png'))]);
  app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
  app.get('/:file', (req, res, next) => PUBLIC.has(req.params.file) ? res.sendFile(path.join(__dirname, req.params.file)) : next());
  const server = http.createServer(app);
  const io = new Server(server);

  // ---------- helpers ----------
  const newId = () => crypto.randomBytes(9).toString('base64url');
  const sha = t => crypto.createHash('sha256').update(t).digest('hex');
  const pub = u => u && ({ id: u.id, name: u.name, elo: u.elo, peak: Math.max(u.peak || 0, u.elo), games: u.games, wins: u.wins, losses: u.losses, draws: u.draws, created: u.created });
  const byName = n => users.get(nameIdx.get(String(n || '').toLowerCase()));
  const hits = new Map();
  function limited(key, max, ms) {
    const now = Date.now(), arr = (hits.get(key) || []).filter(t => now - t < ms);
    arr.push(now); hits.set(key, arr); return arr.length > max;
  }
  setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (!a.length || now - a[a.length - 1] > 600000) hits.delete(k); }, 60000);
  const cleanText = t => String(t || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);

  // ---------- accounts (HTTP) ----------
  function issueToken(u) {
    const token = crypto.randomBytes(24).toString('base64url');
    u.tokens = [...(u.tokens || []), sha(token)].slice(-10);
    store.saveUser(u);
    return token;
  }
  app.post('/api/register', async (req, res) => {
    if (limited('reg:' + req.ip, 5, 3600000)) return res.status(429).json({ error: 'Too many sign ups, try later' });
    const { name, pass, level } = req.body || {};
    if (typeof name !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(name)) return res.status(400).json({ error: 'Username: 3-16 letters, numbers or _' });
    if (typeof pass !== 'string' || pass.length < 6 || pass.length > 100) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (nameIdx.has(name.toLowerCase())) return res.status(409).json({ error: 'That username is taken' });
    const u = { id: newId(), name, nameLower: name.toLowerCase(), pass: await bcrypt.hash(pass, 10), tokens: [],
      elo: LEVELS[level] || LEVELS.beginner, games: 0, wins: 0, losses: 0, draws: 0, created: Date.now(), friends: [], reqIn: [], reqOut: [] };
    u.peak = u.elo;
    users.set(u.id, u); nameIdx.set(u.nameLower, u.id);
    res.json({ token: issueToken(u), user: pub(u) });
  });
  app.post('/api/login', async (req, res) => {
    if (limited('login:' + req.ip, 20, 600000)) return res.status(429).json({ error: 'Too many tries, wait a few minutes' });
    const { name, pass } = req.body || {};
    const u = byName(name);
    if (!u || typeof pass !== 'string' || !(await bcrypt.compare(pass, u.pass))) return res.status(401).json({ error: 'Wrong username or password' });
    res.json({ token: issueToken(u), user: pub(u) });
  });
  app.post('/api/logout', (req, res) => {
    const t = sha(String(req.body?.token || ''));
    for (const u of users.values()) if (u.tokens?.includes(t)) { u.tokens = u.tokens.filter(x => x !== t); store.saveUser(u); }
    res.json({ ok: true });
  });
  app.get('/api/leaderboard', (req, res) => {
    const list = [...users.values()].filter(u => u.games > 0).sort((a, b) => b.elo - a.elo).slice(0, 50).map(pub);
    res.json(list);
  });
  app.get('/api/profile/:name', (req, res) => {
    const u = byName(req.params.name);
    if (!u) return res.status(404).json({ error: 'No such player' });
    const recent = [];
    for (let i = store.mem.games.length - 1; i >= 0 && recent.length < 20; i--) {
      const g = store.mem.games[i];
      if (g.w.id === u.id || g.b.id === u.id) recent.push(g);
    }
    const rank = [...users.values()].filter(x => x.games > 0 && x.elo > u.elo).length + 1;
    res.json({ user: pub(u), rank: u.games ? rank : null, online: online.has(u.id), recent });
  });

  // ---------- sockets ----------
  const online = new Map();      // userId -> Set(socketId)
  const games = new Map();       // gameId -> live game
  const userGame = new Map();    // userId -> gameId
  let queue = [];                // {uid, tc, since}
  const challenges = new Map();  // `${from}>${to}` -> {tc, ts}

  io.use((socket, next) => {
    const t = sha(String(socket.handshake.auth?.token || ''));
    for (const u of users.values()) if (u.tokens?.includes(t)) { socket.uid = u.id; return next(); }
    next(new Error('auth'));
  });

  const toUser = (uid, ev, data) => io.to('u:' + uid).emit(ev, data);
  const toast = (uid, msg) => toUser(uid, 'toast', { msg });

  function friendsView(u) {
    const f = id => { const x = users.get(id); return x && { id: x.id, name: x.name, elo: x.elo, online: online.has(id), inGame: userGame.has(id) }; };
    return { friends: u.friends.map(f).filter(Boolean), reqIn: u.reqIn.map(f).filter(Boolean), reqOut: u.reqOut.map(f).filter(Boolean) };
  }
  const sendFriends = uid => { const u = users.get(uid); if (u && online.has(uid)) toUser(uid, 'friends', friendsView(u)); };
  const presenceChanged = uid => { const u = users.get(uid); if (u) u.friends.forEach(sendFriends); };

  // ---------- games ----------
  const other = c => (c === 'w' ? 'b' : 'w');
  const colorOf = (g, uid) => (g.w.id === uid ? 'w' : g.b.id === uid ? 'b' : null);
  const clockRuns = g => g.status === 'playing' && g.moves.length >= 2;
  const timeLeft = (g, c) => g.times[c] - (clockRuns(g) && g.s.turn === c ? Date.now() - g.turnStart : 0);
  const posKey = s => s.b.join(',') + s.turn + JSON.stringify(s.c) + s.ep;
  function onlyMinor(s, c) {
    const p = s.b.filter(x => x && x[0] === c && x[1] !== 'K');
    return p.length === 0 || (p.length === 1 && (p[0][1] === 'N' || p[0][1] === 'B'));
  }

  function gameView(g) {
    return {
      id: g.id, tc: g.tc, white: g.w, black: g.b, board: g.s.b, turn: g.s.turn, inCheck: E.inCheck(g.s),
      moves: g.moves, times: { w: Math.max(0, timeLeft(g, 'w')), b: Math.max(0, timeLeft(g, 'b')) }, clockRuns: clockRuns(g),
      firstMoveLeft: g.status === 'playing' && g.moves.length < 2 ? Math.max(0, FIRST_MOVE_MS - (Date.now() - g.turnStart)) : null,
      status: g.status, result: g.result, how: g.how, winner: g.winner, eloChange: g.eloChange, drawOffer: g.drawOffer,
      chat: g.chat.slice(-50), rematch: g.rematch || null,
      dc: Object.fromEntries(Object.entries(g.dc).map(([id, t]) => [id, Math.max(0, DISCONNECT_MS - (Date.now() - t))])),
    };
  }
  const sendGame = g => io.to('g:' + g.id).emit('game', gameView(g));

  function createGame(uidA, uidB, tc) {
    queue = queue.filter(q => q.uid !== uidA && q.uid !== uidB);
    const [wId, bId] = Math.random() < 0.5 ? [uidA, uidB] : [uidB, uidA];
    const W = users.get(wId), B = users.get(bId);
    const g = { id: newId(), tc, w: { id: W.id, name: W.name, elo: W.elo }, b: { id: B.id, name: B.name, elo: B.elo },
      s: E.start(), moves: [], times: { w: tc.base * 1000, b: tc.base * 1000 }, turnStart: Date.now(), status: 'playing',
      drawOffer: null, chat: [], dc: {}, reps: new Map(), halfmove: 0 };
    g.reps.set(posKey(g.s), 1);
    games.set(g.id, g);
    for (const uid of [wId, bId]) {
      userGame.set(uid, g.id);
      io.in('u:' + uid).socketsJoin('g:' + g.id);
      toUser(uid, 'queue', { searching: false });
      presenceChanged(uid);
    }
    sendGame(g);
  }

  function eloDelta(ra, rb, score, games) {
    const k = games < 30 ? 32 : 20;
    return Math.round(k * (score - 1 / (1 + 10 ** ((rb - ra) / 400))));
  }

  function endGame(g, winner, how, aborted) {
    if (g.status !== 'playing') return;
    g.times = { w: Math.max(0, timeLeft(g, 'w')), b: Math.max(0, timeLeft(g, 'b')) };
    g.status = 'over'; g.winner = winner; g.how = how; g.drawOffer = null;
    g.result = aborted ? 'aborted' : winner === 'w' ? '1-0' : winner === 'b' ? '0-1' : '1/2-1/2';
    const W = users.get(g.w.id), B = users.get(g.b.id);
    if (!aborted && W && B) {
      const sw = winner === 'w' ? 1 : winner === 'b' ? 0 : 0.5;
      const dW = eloDelta(W.elo, B.elo, sw, W.games), dB = eloDelta(B.elo, W.elo, 1 - sw, B.games);
      W.elo = Math.max(100, W.elo + dW); B.elo = Math.max(100, B.elo + dB);
      W.games++; B.games++; W.peak = Math.max(W.peak || 0, W.elo); B.peak = Math.max(B.peak || 0, B.elo);
      if (sw === 1) { W.wins++; B.losses++; } else if (sw === 0) { B.wins++; W.losses++; } else { W.draws++; B.draws++; }
      g.eloChange = { w: dW, b: dB };
      store.saveUser(W); store.saveUser(B);
      store.addGame({ id: g.id, tc: g.tc, w: { ...g.w, d: dW }, b: { ...g.b, d: dB }, result: g.result, how, moves: g.moves.map(m => m.san), ended: Date.now() });
    }
    for (const uid of [g.w.id, g.b.id]) { if (userGame.get(uid) === g.id) userGame.delete(uid); presenceChanged(uid); }
    sendGame(g);
    setTimeout(() => { if (games.get(g.id) === g && g.status === 'over') games.delete(g.id); }, 10 * 60000);
  }

  function makeMove(g, uid, from, to, pp) {
    const c = colorOf(g, uid);
    if (g.status !== 'playing' || c !== g.s.turn) return;
    const m = E.legal(g.s).find(x => x.from === from && x.to === to);
    if (!m) return toast(uid, 'Illegal move');
    if (m.promo) m.pp = ['Q', 'R', 'B', 'N'].includes(pp) ? pp : 'Q';
    const now = Date.now();
    if (clockRuns(g)) {
      g.times[c] -= now - g.turnStart;
      if (g.times[c] <= 0) { g.times[c] = 0; return endGame(g, onlyMinor(g.s, other(c)) ? null : other(c), 'on time'); }
      g.times[c] += g.tc.inc * 1000;
    }
    const isPawn = g.s.b[from][1] === 'P', isCap = !!g.s.b[to] || m.ep;
    const san = E.san(g.s, m);
    g.s = E.apply(g.s, m);
    g.moves.push({ from, to, pp: m.pp, promo: !!m.promo, castle: m.castle || null, ep: !!m.ep, san });
    g.turnStart = now;
    if (g.drawOffer === other(c)) g.drawOffer = null;
    g.halfmove = isPawn || isCap ? 0 : g.halfmove + 1;
    const k = posKey(g.s); g.reps.set(k, (g.reps.get(k) || 0) + 1);
    if (!E.legal(g.s).length) return E.inCheck(g.s) ? endGame(g, c, 'by checkmate') : endGame(g, null, 'by stalemate');
    if (onlyMinor(g.s, 'w') && onlyMinor(g.s, 'b')) return endGame(g, null, 'by insufficient material');
    if (g.reps.get(k) >= 3) return endGame(g, null, 'by repetition');
    if (g.halfmove >= 100) return endGame(g, null, 'by the 50-move rule');
    sendGame(g);
  }

  // clocks, first-move aborts, disconnects
  setInterval(() => {
    const now = Date.now();
    for (const g of games.values()) {
      if (g.status !== 'playing') continue;
      const t = g.s.turn;
      if (g.moves.length < 2 && now - g.turnStart > FIRST_MOVE_MS) { endGame(g, null, 'game aborted', true); continue; }
      if (clockRuns(g) && timeLeft(g, t) <= 0) { g.times[t] = 0; endGame(g, onlyMinor(g.s, other(t)) ? null : other(t), 'on time'); continue; }
      for (const c of ['w', 'b']) {
        const since = g.dc[g[c].id];
        if (since && now - since > DISCONNECT_MS) { g.moves.length < 2 ? endGame(g, null, 'game aborted', true) : endGame(g, other(c), 'by abandonment'); break; }
      }
    }
  }, 250);

  // matchmaking: same time control, closest rating; the allowed gap grows the longer you wait
  setInterval(() => {
    const now = Date.now();
    for (let i = 0; i < queue.length; i++) {
      const a = queue[i], ua = users.get(a.uid);
      let best = null, bestGap = Infinity;
      for (let j = i + 1; j < queue.length; j++) {
        const b = queue[j], ub = users.get(b.uid);
        if (tcKey(b.tc) !== tcKey(a.tc) || !ua || !ub) continue;
        const gap = Math.abs(ua.elo - ub.elo);
        const waited = Math.max(now - a.since, now - b.since) / 1000;
        const allowed = waited > 20 ? Infinity : 150 + waited * 40;  // few players online? widen fast
        if (gap <= allowed && gap < bestGap) { best = b; bestGap = gap; }
      }
      if (best) { createGame(a.uid, best.uid, a.tc); return; }
    }
  }, 1000);

  io.on('connection', socket => {
    const uid = socket.uid, me = () => users.get(uid);
    socket.join('u:' + uid);
    const first = !online.has(uid);
    if (first) online.set(uid, new Set());
    online.get(uid).add(socket.id);
    socket.emit('me', pub(me()));
    sendFriends(uid);
    if (first) presenceChanged(uid);
    const gid = userGame.get(uid);
    if (gid && games.has(gid)) {
      const g = games.get(gid); socket.join('g:' + gid);
      if (g.dc[uid]) { delete g.dc[uid]; sendGame(g); } else socket.emit('game', gameView(g));
    }
    const q = queue.find(x => x.uid === uid);
    socket.emit('queue', q ? { searching: true, tc: q.tc, since: q.since } : { searching: false });

    const on = (ev, fn) => socket.on(ev, (data = {}) => {
      try { if (limited('ev:' + uid, 40, 5000)) return; fn(data && typeof data === 'object' ? data : {}); }
      catch (e) { console.error(ev, e); }
    });

    on('queue:join', ({ tc }) => {
      tc = validTc(tc); if (!tc) return;
      if (userGame.has(uid)) return toast(uid, 'Finish your current game first');
      queue = queue.filter(x => x.uid !== uid);
      const entry = { uid, tc, since: Date.now() };
      queue.push(entry);
      toUser(uid, 'queue', { searching: true, tc, since: entry.since });
    });
    on('queue:leave', () => { queue = queue.filter(x => x.uid !== uid); toUser(uid, 'queue', { searching: false }); });
    on('game:get', ({ id }) => { const g = games.get(id); if (g && colorOf(g, uid)) { socket.join('g:' + g.id); socket.emit('game', gameView(g)); } });

    on('move', ({ id, from, to, pp }) => {
      const g = games.get(id);
      if (g && Number.isInteger(from) && Number.isInteger(to) && from >= 0 && from < 64 && to >= 0 && to < 64) makeMove(g, uid, from, to, pp);
    });
    on('resign', ({ id }) => { const g = games.get(id), c = g && colorOf(g, uid); if (c) g.moves.length < 2 ? endGame(g, null, 'game aborted', true) : endGame(g, other(c), 'by resignation'); });
    on('draw:offer', ({ id }) => {
      const g = games.get(id), c = g && colorOf(g, uid);
      if (!c || g.status !== 'playing' || g.moves.length < 2) return;
      if (g.drawOffer === other(c)) return endGame(g, null, 'by agreement');
      if (limited('draw:' + uid, 3, 60000)) return toast(uid, 'Slow down on draw offers');
      g.drawOffer = c; sendGame(g);
    });
    on('draw:accept', ({ id }) => { const g = games.get(id), c = g && colorOf(g, uid); if (c && g.drawOffer === other(c)) endGame(g, null, 'by agreement'); });
    on('draw:decline', ({ id }) => { const g = games.get(id), c = g && colorOf(g, uid); if (c && g.drawOffer === other(c)) { g.drawOffer = null; sendGame(g); } });
    on('rematch', ({ id }) => {
      const g = games.get(id), c = g && colorOf(g, uid);
      if (!c || g.status !== 'over') return;
      const opp = g[other(c)].id;
      if (userGame.has(uid) || userGame.has(opp)) return toast(uid, 'Opponent is in another game');
      if (g.rematch === other(c)) { g.rematch = null; createGame(uid, opp, g.tc); return; }
      g.rematch = c; sendGame(g);
    });
    on('chat:game', ({ id, text }) => {
      const g = games.get(id); text = cleanText(text);
      if (!g || !colorOf(g, uid) || !text) return;
      if (limited('chat:' + uid, 5, 5000)) return toast(uid, 'You are sending messages too fast');
      const msg = { from: me().name, text, ts: Date.now() };
      g.chat.push(msg); if (g.chat.length > 200) g.chat.shift();
      io.to('g:' + g.id).emit('chat:game', { id: g.id, msg });
    });

    // friends
    on('friend:add', ({ name }) => {
      const u = me(), t = byName(name);
      if (!t) return toast(uid, 'No player with that name');
      if (t.id === uid) return toast(uid, "You can't add yourself");
      if (u.friends.includes(t.id)) return toast(uid, 'Already friends');
      if (u.reqIn.includes(t.id)) return acceptFriend(u, t);
      if (u.reqOut.includes(t.id)) return toast(uid, 'Request already sent');
      if (t.reqIn.length > 100) return toast(uid, "That player can't take more requests");
      u.reqOut.push(t.id); t.reqIn.push(uid);
      store.saveUser(u); store.saveUser(t); sendFriends(uid); sendFriends(t.id);
      toast(uid, 'Friend request sent to ' + t.name); toast(t.id, u.name + ' sent you a friend request');
    });
    function acceptFriend(u, t) {
      u.reqIn = u.reqIn.filter(x => x !== t.id); t.reqOut = t.reqOut.filter(x => x !== u.id);
      if (!u.friends.includes(t.id)) u.friends.push(t.id);
      if (!t.friends.includes(u.id)) t.friends.push(u.id);
      store.saveUser(u); store.saveUser(t); sendFriends(u.id); sendFriends(t.id);
      toast(t.id, u.name + ' accepted your friend request');
    }
    on('friend:accept', ({ id }) => { const u = me(), t = users.get(id); if (t && u.reqIn.includes(id)) acceptFriend(u, t); });
    on('friend:decline', ({ id }) => {
      const u = me(), t = users.get(id); if (!t) return;
      u.reqIn = u.reqIn.filter(x => x !== id); u.reqOut = u.reqOut.filter(x => x !== id);
      t.reqOut = t.reqOut.filter(x => x !== uid); t.reqIn = t.reqIn.filter(x => x !== uid);
      store.saveUser(u); store.saveUser(t); sendFriends(uid); sendFriends(id);
    });
    on('friend:remove', ({ id }) => {
      const u = me(), t = users.get(id); if (!t) return;
      u.friends = u.friends.filter(x => x !== id); t.friends = t.friends.filter(x => x !== uid);
      store.saveUser(u); store.saveUser(t); sendFriends(uid); sendFriends(id);
    });

    // direct messages (friends only)
    on('dm', ({ to, text }) => {
      text = cleanText(text);
      if (!text || !me().friends.includes(to)) return;
      if (limited('chat:' + uid, 5, 5000)) return toast(uid, 'You are sending messages too fast');
      const d = { from: uid, to, text, ts: Date.now() };
      store.addDM(d); toUser(uid, 'dm', d); toUser(to, 'dm', d);
    });
    on('dm:history', ({ with: w }) => {
      if (!me().friends.includes(w)) return;
      const out = [];
      for (let i = store.mem.dms.length - 1; i >= 0 && out.length < 100; i--) {
        const d = store.mem.dms[i];
        if ((d.from === uid && d.to === w) || (d.from === w && d.to === uid)) out.push(d);
      }
      socket.emit('dm:history', { with: w, msgs: out.reverse() });
    });

    // challenges (friends only)
    on('challenge', ({ to, tc }) => {
      const t = users.get(to); tc = validTc(tc);
      if (!t || !me().friends.includes(to) || !tc) return;
      if (!online.has(to)) return toast(uid, t.name + ' is offline');
      if (userGame.has(uid) || userGame.has(to)) return toast(uid, 'One of you is in a game');
      challenges.set(uid + '>' + to, { tc, ts: Date.now() });
      toUser(to, 'challenge', { from: pub(me()), tc });
      toast(uid, 'Challenge sent to ' + t.name);
    });
    on('challenge:accept', ({ from }) => {
      const key = from + '>' + uid, ch = challenges.get(key);
      challenges.delete(key);
      if (!ch || Date.now() - ch.ts > 60000) return toast(uid, 'That challenge expired');
      if (userGame.has(uid) || userGame.has(from) || !online.has(from)) return toast(uid, "Can't start that game now");
      createGame(from, uid, ch.tc);
    });
    on('challenge:decline', ({ from }) => {
      if (challenges.delete(from + '>' + uid)) toast(from, me().name + ' declined your challenge');
    });

    socket.on('disconnect', () => {
      const set = online.get(uid); if (!set) return;
      set.delete(socket.id);
      if (set.size) return;
      online.delete(uid);
      queue = queue.filter(x => x.uid !== uid);
      const g = games.get(userGame.get(uid));
      if (g && g.status === 'playing') { g.dc[uid] = Date.now(); sendGame(g); }
      presenceChanged(uid);
    });
  });

  server.listen(PORT, () => console.log(`Chess server running: http://localhost:${PORT}`));
})();
