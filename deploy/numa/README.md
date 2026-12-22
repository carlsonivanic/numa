# Numa live

- URL https://numa.kkvj.my.id. Caddy serves the web app from `~/sites/numa` and proxies everything else to `numa-app:10000`.
- `~/apps/numa`: `compose.yml` (copied from here), `.env` (0600: `POSTGRES_PASSWORD`, `APP_ENCRYPTION_KEY`), `db`, `documents`, `logs`.
- Redeploy: commit, then `deploy/numa/deploy.sh`. It makes a backup before it migrates.
- Caddy: copy `numa.caddy` to `~/hosting/apps/`, validate, restart `hosting-caddy`. Keep its path list equal to `web/spa-routes.json`.
- Backups: `backup.sh` to `~/backups/numa`, nightly by the user timer `numa-backup.timer`, keeps 14.

The first database was a copy of Balaka from 2026-12-22. `APP_ENCRYPTION_KEY` is the Balaka key, because the encrypted fields came with the copy. Balaka and Numa do not share data after that.
