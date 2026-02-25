# IND Clan Website — Command Manual

> India's premier Territorial.io clan. Strategic unity. Tactical dominance.

---

## Quick Start (Local)

```bash
# 1. Install dependencies
npm install

# 2. Copy credentials template
copy .env.example .env     # Windows
# cp .env.example .env     # Mac / Linux

# 3. Open .env and fill in your credentials
#    ACCOUNT_NAME=your_territorial_account
#    PASSWORD=your_password

# 4. Start the server
npm start
# → http://localhost:3000
```

For live-reload during development:
```bash
npm run dev
```

---

## Folder Structure

```
IND TERRI WEB/
├── public/          ← Frontend (served statically)
│   ├── index.html
│   ├── style.css
│   └── script.js
├── server/
│   └── index.js     ← Express backend
├── .env             ← Your credentials (never commit)
├── .env.example     ← Safe template
├── .gitignore
├── package.json
└── README.md
```

---

## API Endpoint

| Method | Path               | Description                        |
|--------|--------------------|------------------------------------|
| GET    | `/api/clan-stats`  | Proxied Territorial.io clan stats  |
| GET    | `/api/health`      | Server health + cache age          |

- Cache TTL: **60 seconds** (in-memory, resets on server restart)
- Rate limit: **30 req/min per IP**
- On API failure: serves **stale cache** if available, else error JSON

---

## Environment Variables

| Variable          | Required | Default                    | Description                        |
|-------------------|----------|----------------------------|------------------------------------|
| `PORT`            | No       | `3000`                     | Server port                        |
| `ACCOUNT_NAME`    | **Yes**  | —                          | Territorial.io account username    |
| `PASSWORD`        | **Yes**  | —                          | Territorial.io account password    |
| `FRONTEND_ORIGIN` | No       | `http://localhost:3000`    | CORS allowed origin(s)             |

---

## Deploying to Render (Free Tier)

1. Push project to GitHub (ensure `.env` is in `.gitignore`)
2. Go to [render.com](https://render.com) → **New Web Service**
3. Connect your GitHub repo
4. Set:
   - **Build command**: `npm install`
   - **Start command**: `npm start`
   - **Root directory**: *(leave blank)*
5. Under **Environment Variables**, add `ACCOUNT_NAME`, `PASSWORD`
6. Deploy. Done.

---

## Deploying to Railway

```bash
# Install Railway CLI
npm i -g @railway/cli

railway login
railway init
railway add
railway up
# Set env vars in Railway dashboard
```

---

## Deploying to Vercel (Serverless)

> Note: Vercel works best for serverless functions. For a persistent Express server, prefer Render or Railway.

Create `vercel.json`:
```json
{
  "version": 2,
  "builds": [{ "src": "server/index.js", "use": "@vercel/node" }],
  "routes": [
    { "src": "/api/(.*)", "dest": "server/index.js" },
    { "src": "/(.*)", "dest": "public/$1" }
  ]
}
```
Then `vercel deploy` and set env vars via Vercel dashboard.

---

## Security Notes

- Credentials live **only** in `.env` — never in code or frontend
- Route `/api/clan-stats` is rate-limited and CORS-protected
- Helmet.js sets strict HTTP security headers
- Stale cache protects against upstream API downtime

---

*"Made with strategy and mild aggression."*
