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

Film data and posters come from [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB. TMDB's terms require that notice and their logo, so keep the credit in the page footer.

## Collector views

- **Shelf view** (`/shelf`): covers of everything you own, grouped by label and spine (the default), by director, or by decade.
- **Spines** (`/spines`): the spines you've entered for each numbered line, each *owned*, *wishlisted* or *in the catalog but not owned*, plus a list of gaps. **Every number** shows the full run from #1, where a spine you haven't entered links to the add form with the line and spine filled in. Several releases can share a spine (a 4K reissue usually keeps it): the spine counts as owned if any of them is. Mark which lines are numbered on the Labels page.
- **Stats** (`/stats`): copies, distinct films, total and average spend, acquisitions per month (by acquired date), and copies per label, format and edition. The charts are server-rendered and need no JavaScript; each has a table view.

## Wishlist and watch log

- **Wishlist** (`/wishlist`): things you want, with a priority, an optional target price and notes. Wish for a specific edition (**Wish for a specific edition**, **Add to wishlist** on the add-release form, or its release page), or for a film when any edition will do; **Choose edition** later narrows that to one edition. **Mark acquired** turns a wish into a copy; for an any-edition wish you choose the edition, or add a new one. A copy added any other way doesn't remove the wish, but the entry is marked *you own a copy*.
- **Watch log** (`/watches`): viewings with a date, a rating in half-stars, notes and the copy you watched. Log one here or from a release page. **Owned, never watched** lists films you own with no logged viewing. Removing a copy or release keeps its watch history.

## Scanning barcodes

Open **Scan** (`/scan`) and point the camera at the barcode on the back of the case, or type the digits. Shelf looks the code up in this order:

1. **Your collection**: a release already saved with that UPC. Done instantly.
2. **The lookup cache** (`barcode_lookups` table): earlier UPCitemdb answers. Hits are kept for good; misses are retried after 30 days.
3. **UPCitemdb**: a public retail database. Its answer is cached. Shelf guesses the film title, year, format, edition and label from the listing; check them, because retail listings are often wrong about boutique details.
4. **Manual entry**: the add-release form, prefilled with the code.

Boutique releases are often missing from UPCitemdb. Either way you can **add it as a new release** or **attach the code to a release you added by hand**. Both store the UPC on the release, so the next scan is step 1.

UPCitemdb's free trial allows about 100 lookups a day with no key. Set `UPCITEMDB_USER_KEY` for a paid plan, or `UPCITEMDB_DISABLED=1` to skip it.

### Using your phone

Browsers only allow the camera over HTTPS (or on `localhost`), so a phone needs an HTTPS URL for your computer.

- **Tailscale (recommended)**: install Tailscale on the computer and the phone, run `npm run dev`, then `tailscale serve 3000`. Open the `https://<machine>.<tailnet>.ts.net` URL it prints. Add that hostname to `ALLOWED_DEV_ORIGINS` in `.env.local`, since `next dev` blocks other hostnames.
- **Self-signed**: `npm run dev:https` serves `https://localhost:3000` with a certificate from mkcert. A phone won't trust it unless you install mkcert's root CA on the phone. Open `https://<your-LAN-IP>:3000` and add that IP to `ALLOWED_DEV_ORIGINS`.

Shelf is a PWA: on the phone, use **Add to Home Screen** for an app icon with a Scan shortcut.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js dev server / production build / serve the build |
| `npm run dev:https` | Dev server over HTTPS with a self-signed certificate |
| `npm test` | Unit tests (Vitest): validation, TMDB parsing, filters, UPC lookup, spine gaps, shelf ordering, stats, wishlist and watch helpers |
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
- `src/lib/upc.ts`: UPC normalization, the UPCitemdb client, title guessing and the lookup order (no database access, so it's unit-tested with fakes). `src/lib/barcodes.ts` wires it to the database; `src/app/api/barcodes/` serves it to the scan page.
- `src/lib/spines.ts`, `src/lib/shelf.ts`, `src/lib/stats.ts`: spine-gap computation, shelf grouping and month bucketing for the collector views. Pure functions, unit-tested directly.
- `src/lib/wishlist.ts`, `src/lib/watches.ts`: priorities, edition descriptions and half-star ratings (stored as 1–10).
- `src/components/charts.tsx`: small dependency-free bar and column charts.
- `src/components/barcode-scanner.tsx`: camera scanning with `@zxing/browser`, loaded only on the scan page.

## Notes

- A film typed by hand and the same film from TMDB (same title, years at most one apart) are kept as one: saving a release or wish with the TMDB film takes over the manual one's watches, wishes and releases.
- No authentication yet. Keep it on your machine or LAN until that lands (M5).
- Next.js 16 with Cache Components: read `AGENTS.md` and `node_modules/next/dist/docs/` before changing routing or data fetching.
