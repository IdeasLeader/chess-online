// Saves users, finished games and messages.
// - With MONGODB_URI set (for hosting): uses MongoDB (MongoDB Atlas has a free tier).
// - Without it (on your own PC): saves to data.json next to this file.
// Everything is also kept in memory while the server runs, so reads are instant.
const fs = require('fs');
const path = require('path');

const MAX_GAMES = 5000, MAX_DMS = 20000;

async function createStore() {
  const mem = { users: new Map(), games: [], dms: [] };

  if (process.env.MONGODB_URI) {
    const { MongoClient } = require('mongodb');
    const client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'chess');
    const U = db.collection('users'), G = db.collection('games'), D = db.collection('dms');
    await U.createIndex({ nameLower: 1 }, { unique: true });
    for (const u of await U.find({}, { projection: { _id: 0 } }).toArray()) mem.users.set(u.id, u);
    mem.games = (await G.find({}, { projection: { _id: 0 } }).sort({ ended: -1 }).limit(MAX_GAMES).toArray()).reverse();
    mem.dms = (await D.find({}, { projection: { _id: 0 } }).sort({ ts: -1 }).limit(MAX_DMS).toArray()).reverse();
    console.log(`MongoDB connected: ${mem.users.size} users`);
    return {
      mem,
      saveUser: u => U.replaceOne({ id: u.id }, u, { upsert: true }).catch(e => console.error('saveUser', e.message)),
      addGame: g => { mem.games.push(g); if (mem.games.length > MAX_GAMES) mem.games.shift(); G.insertOne({ ...g }).catch(e => console.error('addGame', e.message)); },
      addDM: d => { mem.dms.push(d); if (mem.dms.length > MAX_DMS) mem.dms.shift(); D.insertOne({ ...d }).catch(e => console.error('addDM', e.message)); },
    };
  }

  const file = process.env.DATA_FILE || path.join(__dirname, 'data.json');
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const u of raw.users || []) mem.users.set(u.id, u);
    mem.games = raw.games || []; mem.dms = raw.dms || [];
    console.log(`Loaded ${file}: ${mem.users.size} users`);
  } catch { console.log('No data file yet, starting fresh:', file); }
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const out = JSON.stringify({ users: [...mem.users.values()], games: mem.games, dms: mem.dms });
      fs.writeFile(file + '.tmp', out, e => { if (!e) fs.rename(file + '.tmp', file, () => {}); });
    }, 500);
  };
  return {
    mem,
    saveUser: () => save(),
    addGame: g => { mem.games.push(g); if (mem.games.length > MAX_GAMES) mem.games.shift(); save(); },
    addDM: d => { mem.dms.push(d); if (mem.dms.length > MAX_DMS) mem.dms.shift(); save(); },
  };
}

module.exports = { createStore };
