# CricketIQ

Vite + React 18 + TypeScript + Tailwind v3 + Supabase.

## Setup (PowerShell)
```powershell
npm install
Copy-Item .env.example .env   # then fill in your Supabase URL + anon key
npm run dev
```

Run `001_cricketiq_schema.sql` and then `009_team_management.sql` in the Supabase SQL editor for a fresh database. When upgrading an existing database, run any required numbered updates in order through `009_team_management.sql` so the admin team editor and public team cards have their required fields.

## Structure
- `src/lib/cricket.ts`  base-6 overs math, SR / average / economy, form guide
- `src/lib/badges.ts`   Hall of Fame badges
- `src/lib/best-xi.ts`  Best XI builder, swap candidates
- `src/lib/types.ts`    `PlayerStats` (flat view of players + batting_stats + bowling_stats)
- `src/index.css`       Ocean Edge tokens, glass-card, holo-card, glow utilities
- `public/sw.js`        cleanup-only service worker (no offline cache)

Add `public/icon-192.png` and `public/icon-512.png` for the PWA manifest.
