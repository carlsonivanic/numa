# Builder rules

1. One task. Do not wait for or poll other agents. If something you need is missing, build against `docs/numa/` and say so in the report.
2. Edit only the paths your task names. Another agent can work in the same checkout. Re-read a shared file directly before you edit it.
3. Git: commit only your own paths at the end (`git add <paths> && git commit`). No push, stash, reset, checkout, rebase. Commit message ends with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
4. Never touch: `~/local/balaka*`, `~/apps/balaka`, containers `balaka-*`, `~/hosting`, other apps' ports. Never run anything against the Balaka database. The DEV database (compose in `dev/`) is a disposable copy: you can write to it.
5. The dev data is real company data. Do not send it anywhere outside this machine. Do not put it in code, docs, tests or commits. Screenshots go to `/tmp/numa-shots/`, never in git.
6. Least code that does the job. Reuse the shared kit and existing services. No speculative options.
7. UI work: read `docs/numa/SPEC.md`, `docs/numa/DESIGN.md`. Then read `~/local/_ref/anti-slop/skills/antislop-ui/SKILL.md`, and for mobile `~/local/_ref/emil-skills/skills/mobile-native/SKILL.md`. Foundation also reads `antislop-copywriting`, `antislop-layoutmobile`, `emil-design-eng`, `apple-design`.
8. Copy = ASD-STE100: short sentences, active voice, one word for one thing (use the SPEC section 2 words), verb on buttons, no em dash, no hype. Errors say what happened and what to do.
9. States: every screen has loading (skeleton shaped like the content), empty (what it is + one action), error (retry). Forms keep input after an error, disable submit while saving, show field errors at the field. Destructive actions ask first and say what happens.
10. Permissions: hide actions the user cannot do (session `permissions`).
11. Visual check before you report: Playwright screenshots at 1280x800 and 390x844 of every screen you built, OPEN each PNG, fix what is wrong, shoot again. Check: overflow, clipped text, wrapped labels, raw enums, wrong language, boxes in boxes.
12. Gates: `cd web && pnpm typecheck && pnpm lint && pnpm build`; backend: the tests you wrote pass. Paste the result line.
13. Report: max 30 lines. Done, not done, gate results, screenshot paths, decisions, bugs found outside your paths.
