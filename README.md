# Shelf: Blu-ray Collection Manager

A self-hosted collection manager for boutique Blu-ray releases. It models *editions*, not just films: label, line, spine number, format, region, limited and steelbook editions, special features, and your physical copies.

## Setup

```bash
npm install
cp .env.example .env.local   # add your TMDB key (optional; manual film entry works without it)
npm run db:migrate           # creates data/collection.db
npm run db:seed              # adds common boutique labels and lines (safe to rerun)
npm run dev                  # http://localhost:3000
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js dev server / production build / serve the build |
| `npm test` | Unit tests (Vitest): validation, TMDB parsing, filters |
| `npm run test:e2e` | Builds, then runs Playwright against a throwaway `data/e2e.db` |
| `npm run typecheck` / `lint` | `tsc` and ESLint |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` / `db:seed` / `db:studio` | Apply migrations / seed labels / browse the DB |

## Layout

- `src/db/schema.ts`: Drizzle schema. Film ↔ Release is many-to-many; Release (the product) is separate from Copy (a disc you own); spine numbers are scoped to a Line.
- `src/lib/queries.ts`: reads. Each calls `connection()` so it runs per request under Cache Components.
- `src/app/actions.ts`: server actions for every write.
- `src/lib/validation.ts`: zod schemas for every form.
- `src/lib/tmdb.ts` + `src/app/api/tmdb/search`: TMDB client and a proxy, so the key stays server-side.

## Notes

- No authentication yet. Keep it on your machine or LAN until that lands (M5).
- Next.js 16 with Cache Components: read `AGENTS.md` and `node_modules/next/dist/docs/` before changing routing or data fetching.
