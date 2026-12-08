# Ranniti

Ranniti is a full-stack Indian Knowledge Systems (IKS) × esports learning app. It pairs a five-round captain strategy game with a team draft and daily practice check-ins, backed by a Node.js API and SQLite.

The IKS connections are contemporary learning prompts: **Abhyāsa** (purposeful practice), **Yukti** (reasoned strategy), **Samatva** (composure), and **Dharma** (fair and responsible play). Esports is modern; the app does not suggest that esports existed historically.

## Run locally

Requires Node.js 20 or newer.

```sh
npm install
cp .env.example .env
npm start
```

Open [http://localhost:3000](http://localhost:3000). For automatic server restarts during development, use `npm run dev`. The default SQLite file is `data/ranniti.sqlite`; the directory is created automatically and is excluded from Git.

Configuration is through environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `NODE_ENV` | — | Set to `production` on a hosted service |
| `DATABASE_PATH` | `./data/ranniti.sqlite` | SQLite file path; use a mounted persistent disk in production |

Run the API tests with `npm test`.

## What is saved

- Match answers, server-calculated scores (0–500), feedback, and personal best.
- Five-player squad drafts and server-calculated value coverage.
- Daily check-ins for each of the four practice values.

The browser creates a random anonymous ID and sends it to the API; no account or personal details are requested. Data is associated with that browser ID. Clearing local site storage loses the browser's link to its existing records. This identifier is not an account credential, so this app is intended for personal, low-sensitivity progress—not private or regulated data.

The server validates every submitted choice and calculates scores itself. The API is same-origin and does not enable cross-origin access. SQLite foreign keys, unique daily check-ins, request size limits, and basic browser security headers are enabled.

## API

All `/api` endpoints except `/api/health` require a UUIDv4 in the `X-Player-Id` header.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health and SQLite connectivity |
| `GET` | `/api/game` | Public round prompts and choices |
| `GET` | `/api/state?date=YYYY-MM-DD` | Match totals, best score, latest squad, and date's practice |
| `GET` / `POST` | `/api/matches` | Read match history / submit five round choices |
| `GET` | `/api/roster` | Six-player draft roster and profiles |
| `GET` / `POST` | `/api/squads` | Read squad history / save a five-player draft |
| `GET` / `POST` | `/api/practice` | Read or mark a value check-in for a date |
| `GET` | `/api/values` | Four value explanations and daily prompts |

Errors return a JSON object with an `error` message and an appropriate HTTP status.

## Public deployment

`render.yaml` is a Render Blueprint for a Node web service with a 1 GB persistent disk mounted at `/var/data`. The SQLite database is configured at `/var/data/ranniti.sqlite`; the persistent disk is required because an ephemeral filesystem would lose progress on restart. The Blueprint uses Render's paid Starter service plan because persistent disks are not available on its free web services. Review the plan and pricing in your Render account before deploying.

To deploy, push this repository to GitHub, sign in to Render, create a new Blueprint from the repository, and approve the service and persistent disk. No API key or secret is required by this app. Actual public deployment requires the owner's Render account and approval; this repository does not claim that a live service has been deployed.

The included `Dockerfile` can also be used on another container host. Mount a persistent writable volume at `/data`, retain `DATABASE_PATH=/data/ranniti.sqlite`, and route public HTTPS traffic to the container's port `8080`. Do not place SQLite on an ephemeral container filesystem.
