# Chess Online

A chess.com-style chess website: accounts, rated matchmaking, Elo, live 1v1 games with clocks, friends, direct messages, in-game chat, challenges, rematches, a leaderboard, profiles, and 5 offline bots.

The server checks every move and runs the clocks, so nobody can cheat by editing the page.

---

## 1. Run it on your own PC (to test)

1. Install **Node.js** (the "LTS" version) from https://nodejs.org
2. Open a terminal in this folder and run:
   ```
   npm install
   npm start
   ```
3. Open **http://localhost:3000** in two different browsers (for example Chrome and Edge, or one normal window and one incognito window), make two accounts, and press Play in both to test a game.

On your PC everything is saved to `data.json` in this folder.

---

## 2. Put it online for everyone (free)

You need three free accounts: **GitHub** (holds your code), **MongoDB Atlas** (saves accounts and ratings), and **Render** (runs the server).

### Step A: Database (MongoDB Atlas)
1. Sign up at https://www.mongodb.com/cloud/atlas and create a **free M0** cluster.
2. **Database Access** → add a database user with a username and password. Write the password down.
3. **Network Access** → Add IP Address → **Allow access from anywhere** (`0.0.0.0/0`). Render's addresses change, so this is needed.
4. Click **Connect** → **Drivers** and copy the connection string. It looks like:
   `mongodb+srv://USER:<db_password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`
   Replace `<db_password>` with your real password.

### Step B: Code (GitHub)
1. Make a new repository on https://github.com (it can be private).
2. Upload everything in this folder **except** `node_modules` and `data.json` (the `.gitignore` file already skips them if you use Git).

### Step C: Server (Render)
1. Sign up at https://render.com with your GitHub account.
2. **New** → **Web Service** → pick your repository.
3. Settings:
   - **Runtime:** Node
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** Free
4. Under **Environment Variables** add:
   - `MONGODB_URI` = the connection string from Step A
5. Click **Create Web Service**. After a minute or two you get a link like `https://your-chess.onrender.com`. Send it to anyone!

> ⚠️ Don't skip `MONGODB_URI` on Render. Without it the server saves to a file, and Render's free plan wipes files on every restart, so everyone's accounts would disappear.

### Things to know about the free plan
- Render's free server **goes to sleep after 15 minutes with nobody on it**. The next visitor waits about a minute while it wakes up. Render's $7/month Starter plan never sleeps.
- A restart or redeploy ends any games that were in progress at that moment. Accounts, ratings, friends and messages are kept in MongoDB.
- The free MongoDB cluster holds 512 MB, which is plenty for thousands of players.

### Updating the site later
Change the files, push them to GitHub, and Render redeploys automatically.

---

## How it works

| File | What it does |
|---|---|
| `server.js` | Accounts, matchmaking, live games, clocks, Elo, friends, chat, leaderboard |
| `store.js` | Saves data to MongoDB (online) or `data.json` (on your PC) |
| `index.html`, `style.css`, `app.js` | The website |
| `engine.js` | Chess rules and the bots, shared by the website and the server |
| `bot-worker.js` | Runs the bots in the background so the page stays smooth |
| `wK.png` … `bP.png` | Piece images |

**Rules the server enforces:** legal moves only, checkmate, stalemate, threefold repetition, the 50-move rule, insufficient material, flagging on time (a draw if the winner can't possibly mate), a 30-second limit on the first move (or the game is aborted), and a loss after 60 seconds disconnected.

**Elo:** everyone starts at 1200. The K-factor is 32 for your first 30 games, then 20.

**Matchmaking:** you're paired with someone on the same time control near your rating. The allowed rating gap grows the longer you wait.

**Safety basics:** passwords are hashed with bcrypt, login and chat are rate-limited, and usernames are limited to letters, numbers and `_`.
