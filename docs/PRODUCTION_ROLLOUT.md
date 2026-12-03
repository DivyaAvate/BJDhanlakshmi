# Production rollout — mandatory steps

## MANDATORY: hash admin passwords right after deploying

**Run `scripts/hash-admin-passwords.cjs` on production right after deploying, or all admins will be locked out.**
Full release procedure: [release/DEPLOY_STEPS.md](../release/DEPLOY_STEPS.md) (step 7).

`/api/admin/login` accepts only bcrypt-hashed credentials (`admins.password` or `admins.pin` starting with `$2`).
A plain-text value never matches, so the admin gets "Invalid phone number or password" even with the right password.
The script hashes each plain-text password/PIN in place, and the same passwords keep working.
Rows that are already hashed are skipped, so running it again is safe.

On the server, in the app directory (for example `/www/wwwroot/bjdhanlakshmi`):

1. **Back up the `admins` table first.** The backup holds plain-text credentials, so keep it private.
   ```bash
   mysqldump -u <DB_USER> -p --single-transaction <DB_NAME> admins > ~/admins_before_hash_$(date +%Y%m%d_%H%M%S).sql
   ```
2. **The script is in the release ZIP** as `scripts/hash-admin-passwords.cjs`, compiled from `scripts/hash-admin-passwords.ts`
   with esbuild. It needs no `tsx`.
3. **Check which database it will use.** The script reads `DATABASE_URL` from `.env`. If that isn't set, it builds the URL
   from `DB_HOST`/`DB_USER`/`DB_PASSWORD`/`DB_NAME`, and `DB_NAME` defaults to `latest_dhanalkshmi_db`.
   Make sure the production `.env` names the production database.
4. **Run it** from the app directory, after `npm ci --omit=dev`. Its imports `bcryptjs`, `mysql2` and `dotenv` are runtime
   dependencies, so they are already installed.
   ```bash
   node scripts/hash-admin-passwords.cjs
   ```
   Expected: `Hashed credentials for admin id=… (…)` for each plain-text row, then `Done. Updated N admin account(s).`
5. **Verify.** Both columns should be hashed for every row, and an admin can log in at `/admin`:
   ```sql
   SELECT id, username, password LIKE '$2%' AS password_hashed, pin LIKE '$2%' AS pin_hashed FROM admins;
   ```

Re-run the script whenever admins rows are restored or imported from a dump that may hold plain-text credentials.

Password/PIN changes made in the admin Profile page are stored as bcrypt hashes, so they keep working at login.
