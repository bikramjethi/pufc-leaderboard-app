# TODO

> Status as of 2026-12-05. `[x]` = done, `[ ]` = pending. A parent item stays unchecked
> until all its sub-items are done; italic notes say what exists today.

## High Priority

- [x] Implement admin fallback flow: **Export Supabase data back to repo JSON by year**.
  *Works locally: Admins Corner -> Backfill writes the JSON files into the working tree. Committing them is still manual (see the GitHub item below).*
- [x] Add admin UI action in Match Entry/Admin area:
  - [x] Year input/select (`2024`, `2025`, `2026`, future years)
    *Hardcoded list 2024-2030 in `AdminsCorner.jsx`; years beyond 2030 need a code change.*
  - [x] Button: `Update File Entry` (or `Export to Repo`)
    *Shipped as `Backfill`.*
- [ ] Implement secure server-side export endpoint (not frontend-only file writes):
  *Partial. The endpoint is `POST /api/backfill-from-supabase` in `scripts/save-match-server.js`. It has no authentication and uses an open CORS policy together with the Supabase service-role key. Acceptable only as a localhost tool; it must not be deployed as is.*
  - [x] Read season data from Supabase
  - [x] Generate JSON payloads matching current repo file shapes
  - [ ] Commit changes to GitHub (or open PR) from server-side integration
    *No git/GitHub code exists yet.*

## Year Rules (as agreed)

- [x] For `2024` and `2025`:
  - [x] Do **not** recompute attendance/stats from weekly matches
  - [x] Export/update only `src/data/attendance-data/{year}.json` unless explicitly requested otherwise
    *Enforced by the `season >= 2026` guard in the export endpoint.*
- [x] For `2026+`:
  - [x] Keep full recomputation behavior for leaderboards
    *Done in the database: `upsert_match_entry` and `refresh_season_stats`.*
  - [x] Export/update:
    - `src/data/attendance-data/{year}.json`
    - `src/data/attendance-data/leaderboard/{year}.json`
    - `src/data/leaderboard-data/{year}.json`
    *The export also refreshes `src/data/player-profiles.json`.*

## Safety / Operations

- [ ] Prefer PR-based export commits (safer than direct push).
  *Blocked on the GitHub integration above.*
- [ ] Add audit fields/logging for admin export actions (who, when, year, result).
  *Nothing exists in the schema, scripts or UI yet.*
- [ ] Add one-click parity check view for DB vs repo JSON counts before export commit.
  *Partial: a CLI check exists (`npm run verify:supabase:2026`), but there is no admin UI view.*
- [x] Document rollback: disable Supabase read flags and fall back to JSON if needed.
  *See README "Backup and rollback" and `docs/ops-runbook.md` "Fast Rollback Strategy".*

## Optional Hardening

- [ ] Add admin role-management UI (instead of manual SQL for `user_roles`).
  *Roles are still assigned by SQL only.*
- [ ] Enforce stronger auth policy (password rules + email verification, optional MFA).
  *Not enforced in app code. This is a Supabase dashboard setting, so it cannot be verified from this repo.*

## Documentation

- [ ] Update User guide docs with app screenshots and flow explanations.
  *Today the guides are text-only: no screenshots and no step-by-step flows.*
  - [ ] Guest guide (`docs/user-guide/guest.html`)
  - [ ] Admin guide (`docs/user-guide/admin.html`)
    *Should also cover the new Track all / Update all buttons in Admins Corner -> Add Player.*
