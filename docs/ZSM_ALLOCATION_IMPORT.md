# Importing ZSM prize allocations

`scripts/import-zsm-allocation.ts` writes approved per-ZSM quantities from a CSV into
`zsm_prize_inventory`. Approved files live in `docs/`: `allocation_zsm472.csv` and
`allocation_zsm589.csv` (confirmed 2026-12-04).

Each Diamond (ZSM) has its own independent prize stock (its `zsm_prize_inventory` rows); draws only
read and consume their own Diamond's rows. `prizes.total_quantity` is just the sum of all Diamonds'
allocations: the importer raises it to that sum automatically (never lowers it, never touches
`drawn_quantity`), so one Diamond's allocation never blocks another's. `release/allocation_zsm589.sql`
does the same on the live server; run `release/allocation_zsm472.sql` first if 472 is not loaded yet.

The database comes from `DATABASE_URL` in the env file named by `DOTENV_CONFIG_PATH` (default `.env`).
Every run prints the host and database name first.

## 1. Dry run (always do this first)

No flags needed. It validates the file, prints each ZSM's requirement against its allocation, and writes nothing.

```powershell
$env:DOTENV_CONFIG_PATH=".env.live-local"; npx tsx scripts/import-zsm-allocation.ts docs/allocation_zsm472.csv
```

## 2. Apply to a local database

`--db` must exactly match the database the script connects to. Otherwise it refuses and writes nothing.

```powershell
$env:DOTENV_CONFIG_PATH=".env.live-local"; npx tsx scripts/import-zsm-allocation.ts docs/allocation_zsm472.csv --apply --db dhanlakshmi_live_local
```

## 3. Apply to production (any host other than localhost / 127.0.0.1)

This also requires `--confirm-production`. The script prints the host, the database and the rows and units per ZSM,
then counts down 10 seconds before writing. Press Ctrl+C during the countdown to abort.

```powershell
$env:DOTENV_CONFIG_PATH=".env.production"; npx tsx scripts/import-zsm-allocation.ts docs/allocation_zsm472.csv --apply --db <production_db_name> --confirm-production
```

## What it refuses (nothing is written)

- `--apply` without `--db`, or a `--db` that differs from the connected database.
- A non-local host without `--confirm-production`.
- An unknown ZSM or prize, a quantity that isn't a non-negative integer, or a duplicate ZSM/prize row.
- A quantity below what has already been drawn for that ZSM/prize.

## What it changes besides zsm_prize_inventory

- `prizes.total_quantity`, raised to the sum of all Diamonds' allocations for every prize where that sum is
  higher. It is never lowered. The dry run lists these raises.

## What it only warns about

If any ZSM's allocation is below what its current BSM tiers, ASMs, RSMs and the 117-gift list need,
it prints a WARNING and still imports. Tiers rise as more coupons are assigned, so re-run the dry run
before the draws.
