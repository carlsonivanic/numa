# Build phases

| Phase | WP | What | Paths | After |
|---|---|---|---|---|
| 1 | 1A Backend core | dev stack, session API, logic fixes, CONTRACT part A | `src/`, `dev/`, `Dockerfile`, `.dockerignore` | |
| 2 | 1C Backend rest | CONTRACT part B, skin for server pages | `src/` | 1A |
| 1 | 1B Foundation | web app, tokens, brand, component kit, shell, sign-in, PWA, gallery | `web/` | |
| 2 | 2A Home, Money, Insights | | `web/src/features/{home,money,insights}` | 1A 1B |
| 2 | 2B Sales, Purchases | | `web/src/features/{sales,purchases}` | 1A 1B |
| 3 | 3A Stock, Team, Me | | `web/src/features/{stock,team,me}` | 2 |
| 3 | 3B Taxes, Settings, Tools, search | | `web/src/features/{taxes,preferences,search}` | 2 |
| 4 | Verify, polish, deploy | lead | | 3 |
