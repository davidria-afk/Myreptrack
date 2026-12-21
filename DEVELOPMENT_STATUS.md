# MYREPTRACK development status

## Phase 2 implemented on development/phase-2, pending review

Configured builds support email/password sign-in, optional persistent sessions, invite acceptance, recovery, password changes, private profiles, account deletion and admin management. The five fitness screens still use examples. The public deployment remains the phase 1 demo. See [local setup and release gates](supabase/README.md).

The members table combines membership, activity, block state and a single role. Supabase Auth manages pending invitations and token expiry. No second invitation token store is needed. RLS uses live membership for private profile and photo access. Blocking revokes data access rather than deleting the Auth identity. The browser rechecks membership on focus. Unconfigured builds retain demo mode. This phase requires connectivity for account access. Offline workout support belongs to phase 3.

### Validation

Local ESLint, TypeScript, Deno type checking, eight Vitest tests, both production builds and the existing desktop/mobile offline demo checks passed. Both migrations applied to local Supabase. Synthetic tests with local Auth, Mailpit, Deno, PostgREST, Storage and Chromium verified signup denial, invitation and resend, password setup and recovery, rejection of reused links, mobile login and session reload, profile edits and isolation, promotion permissions, private downloads, block/unblock and self-deletion. The test reauthenticates after changing a password because Auth revoked the earlier session.

No remote database or production secrets were used. Real email delivery, expired links on target devices, hosted Edge gateway configuration and deletion with owned photos remain release checks. The integration test runs the handler directly in Deno. Photo uploads in the UI and private workout tables are future phases. No real data until security review and approval.

## Phase 1 published

React 19, TypeScript, Vite, Tailwind and Recharts power a responsive demonstration. The five hash routes support Pages refreshes under /Myreptrack/. Settings persist Dutch or English and light or dark mode locally. The provisional logo and generated gym image are bundled locally. Dashboard, plan selection, exercise filters, progress, measurements and administration use fictional examples. Selecting a workout only previews it.

## Run and verify

Use Node 24 and run `npm ci`, then `npm run dev`. Open the Vite origin at `/Myreptrack/`. To test the service worker, run `npm run build`, start `npm run preview -- --host 127.0.0.1 --strictPort`, then run `npm run smoke` in another terminal. Set CHROME_PATH if Chromium is outside /usr/bin/chromium.

Local lint, TypeScript, two Vitest tests and production build passed after clean installation. Chromium passed at 360 and 1280 px including workout preview, preferences, offline reload, filters, charts and navigation. The service worker precaches the shell. No offline workout storage exists yet. Physical Android/iOS installation, update behavior and a full accessibility audit remain unverified. npm reported deprecated ESLint 9 and transitive glob 11. Review upgrades before release.

GitHub Pages reports workflow mode. CI verifies pull requests and main. Deployment requires manual dispatch on approved main with publish enabled. The phase 1 demo and subsequent icon update deployed successfully. Protect the github-pages environment with reviewers before release where available.

## Next steps

Review phase 2 and validate a separate hosted test instance before enabling accounts publicly. Verify EU region and free tier separately. No production credentials are required here. Later phases cover real training, Dexie persistence and sync, statistics, measurements and photos, Withings feasibility, backup restore, email delivery and release validation. Resolve assisted and unilateral calculation rules before implementing statistics. The original app remains untouched.

## Phase 3A — exercise library

Account builds need migration 20261218000100 after both account migrations. Apply only that new migration on an existing phase 2 database. The online library includes 20 shared exercises, personal copies, editing, search, filters, favorites, archival and restoration. Private settings and notes share a text field in exercise_preferences alongside the favorite flag. Exercise edits check revision IDs. Concurrent changes to the same preference field use last write wins. Demo builds still use fixtures. Later work includes photo upload and purge, publication proposals, offline sync, quick logging and training-derived history, sorting and weights.

## Phase 3B — private workout plans

Apply 20261221000100_plans.sql after exercises. Online members can create and edit plans, copy them, use three editable presets, reorder shared and personal exercises and set fixed or ranged reps and per-exercise rest in seconds. Presets resolve the seeded shared names and are hidden if a dependency is unavailable. Initial values are 3 sets of 10 and 90 seconds of rest. Saving checks membership and revision and commits ordered items together. Archived exercises stay visible in plans but must be restored or removed before editing can be saved. Edits are in memory until saved. Session recording, timers, offline training and calendar scheduling are separate steps. Demo builds still show sample training.

## Phase 3C — workout recording

Install 20261222000100_sessions.sql after plans. The authenticated Training screen starts free workouts or plans and can repeat the last completion. An active session is device-local in IndexedDB. Mutations check the local revision to reject competing tabs. On completion the ordered checked sets and exercise names are frozen into a JSON snapshot and queued atomically. A per-owner UUID makes retries idempotent. Return to Training with connectivity to retry sync. History loads online. The active workout can resume with a valid local session and cached shell. Device storage can be evicted. Remote blocking takes effect on reconnection. Unsynced records are retained on logout for the same account.

Volume includes both dumbbells for per-hand entries and external added weight only. Bodyweight and assistance are excluded pending confirmation of counting rules. Wake lock, optional sound and vibration depend on platform support and foreground visibility. History edits, recovery of deleted sessions, dedicated PR and progression analysis and replacing the example dashboard are future work. No changes to the hosted database in this development step.
