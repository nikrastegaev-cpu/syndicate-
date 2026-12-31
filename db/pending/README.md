# Optional catalog activation (not deployed)

The frontend only shows products returned in the authenticated rewards RPC price catalog, or already owned. The production six-item catalog remains fully supported.

After a database owner reviews the current deployed function against the repository and tests on staging, the expansion SQL adds three original SVG badges: Страж (90), Компас (130), Феникс (190) Sparks. The guarded transaction replaces only the price literal and badge classification; existing balances, roles, permissions, ownership, idempotency, ledger and skin behavior are unchanged. No grants or purchases are created by activation.

The rollback is intended **before new purchases are accepted** and deliberately refuses when a new badge has been bought. In that case preserve existing ownership/equip capabilities and retire new sales via a separately reviewed migration. Do not remove ledger rows or change balances. Apply only during a maintenance window, and verify old and new RPC paths with staging data.

## Mascot appearance

The confirmed production rewards definition at preparation had fingerprint
`73b59b372b8acf5a1981369acac89ae0`. The baseline fixture contains the function
definition only. It contains no wallet rows or invite credentials.

`mascot_rewards_apply.sql` adds a nullable, constrained `wallet.mascot` slot
and replaces the documented RPC only if it still matches that snapshot.
`mascot_white` is proposed at 120 Sparks. Purchases use the existing wallet lock,
ownership ledger and invite credential. Equip requires a purchase. Selecting
NULL clears only the mascot slot. The client requires the server to advertise
the mascot slot and the item before it shows a buy control.

For the isolated database and mobile entry-point checks, run from the project root:

```sh
npm install --no-save --no-package-lock @electric-sql/pglite@0.6.4 playwright@1.56.1
npx playwright install chromium
node tools/mascot-db-check.mjs --browser
```

On a disposable local PostgreSQL 17 database, set the standard connection
variables and `PSQL` if it is outside PATH, then run
`python3 tools/mascot-pg-check.py`. It loads the production rewards and login
definitions without production rows, logs in with two synthetic accounts and
verifies that an independent second purchase session waits on a database lock
and cannot charge twice. The check also validates a transaction rollback,
the before-sale migration rollback, the after-sale rollback guard, access
denial, account isolation, and wallpaper and purchase persistence.

The database check covers SQL directly. Production activation still needs a
verified restorable backup and a controlled production API login to run the
post-deployment smoke check. No production writes were made.

`mascot_rewards_rollback.sql` restores the exact previous RPC before the first
purchase. It refuses to delete an active slot once purchases exist. To withdraw
the product after a purchase, retire new sales while preserving all existing
ownership, equipment and ledger information.
