# PHÉNIX — le jeu de l'imposteur

## Backend (VPS)
1. Point a (sub)domain, e.g. api.example.com, to your VPS. Ports 80/443 open.
2. `cp .env.example .env` and edit DOMAIN + ORIGIN (your Vercel URL).
3. `docker compose up -d --build`  (Caddy gets the Let's Encrypt certificate automatically)

## Frontend (Vercel Hobby)
Import the repo, set Root Directory to `web`, add env var `NEXT_PUBLIC_SERVER_URL=https://api.example.com`.

## Local dev
`cd server && npm i && MIN_PLAYERS=2 npm start` — then `cd web && npm i && npm run dev`.
Open several browser tabs (use a private window per player, since identity is stored in the browser).

## Rules
5–12 players. One imposter gets a close-but-different word. Clue rounds then a secret vote; most-voted is burned.
Burned innocent: 5 s defense, class applause (majority) = reborn (once per player). Burned imposter: one guess at the innocents' word.
Imposter wins when only one innocent remains. Edit word pairs in `server/words.js`.
