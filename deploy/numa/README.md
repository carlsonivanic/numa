# Numa live

- URL https://numa.kkvj.my.id. Caddy serves the web app from `~/sites/numa` and proxies everything else to `numa-app:10000`.
- `~/apps/numa`: `compose.yml` (copied from here), `.env` (0600: `POSTGRES_PASSWORD`, `APP_ENCRYPTION_KEY`), `db`, `documents`, `logs`.
- Redeploy: commit, then `deploy/numa/deploy.sh`. It makes a backup before it migrates.
- Caddy: copy `numa.caddy` to `~/hosting/apps/`, validate, restart `hosting-caddy`. Keep its path list equal to `web/spa-routes.json`.
- Backups: `backup.sh` to `~/backups/numa`, nightly by the user timer `numa-backup.timer`, keeps 14.

The first database was a copy of Balaka from 2026-12-22. `APP_ENCRYPTION_KEY` is the Balaka key, because the encrypted fields came with the copy. Balaka and Numa do not share data after that.

## Kemasku instance

- URL https://acc.kemasku.id, for Kemasku, through the tunnel container `hosting-cloudflared-kemasku` of the Kemasku Cloudflare account (route set in that dashboard). Own database, encryption key, documents and backups; nothing is shared with numa except the `numa:local` image and the web files in `~/sites/numa`.
- Containers `numa-kemasku-app` and `numa-kemasku-db` (compose project `numa-kemasku`), files in `deploy/kemasku/`, live folder `~/apps/numa-kemasku` (`.env` with its own `POSTGRES_PASSWORD` and `APP_ENCRYPTION_KEY`, `admin-login.txt` with the first admin).
- `deploy.sh` redeploys both instances. Caddy: `deploy/kemasku/kemasku.caddy` in `~/hosting/apps/`, keep its path list equal to `numa.caddy`. Backups: `~/backups/numa-kemasku`, timer `numa-kemasku-backup.timer`.
- Started empty on 2026-12-22: migrations only, no industry pack. The first admin `kemasku` came from a one-time bootstrap run with `-e APP_BOOTSTRAP_ADMIN_USERNAME=... -e APP_BOOTSTRAP_ADMIN_PASSWORD=...`.
