# Acceptance tests
Use synthetic accounts A/B/admin. CI lint/typecheck/unit/integration/build; browser E2E and real Android/iPhone PWA tests.
- Auth: invite only, expired invite, reset/change password, persistent session, block/unblock, role escalation rejected, account deletion/export.
- Privacy: A cannot read/write B via direct API, guessed IDs or storage URLs; app admin cannot read private records; shared proposal excludes private notes; no secrets in bundle/logs.
- Exercises/plans: create/edit/duplicate/archive, favorites/filter/reorder, fixed/range reps, history unchanged after plan edits.
- Session: previous results, per-set autosave, add/skip/replace, rest timer, resume after reload, quick entry, edit/delete/restore within 30 days.
- Offline: airplane mode after first login, restart mid-session, reconnect, repeated requests no duplicates, two-device conflict, pending photo upload, logout warning, quota/error status; no external service startup dependency.
- Statistics: 3×10×22kg×2=1320kg bilateral; mixed sets; mode and tie, 30 days AND six sessions plateau, two consecutive target successes, four PR types, date boundaries and period comparison. Validate bodyweight/assisted/unilateral semantics separately.
- Body: BMI, all measurements, goals, monthly reminder, front/side/back comparison, source labels, edit/delete, private photos and compression.
- Withings: consent, only post-connection data, duplicate IDs, token expiry, daily/manual/stale-on-open, disconnect retains data, errors/manual fallback.
- Backup: daily encrypted DB+photos, 30-day expiry, restore drill, deleted-account handling, 80% warning, personal download; verify free-tier feasibility.
- UI: five tabs, fixed home, NL/EN, light/dark, touch/keyboard/contrast, responsive charts; Pages deep links and PWA updates.
Release only after passing critical security/data-loss tests; report unsupported platform features and unresolved integrations.
