# MYREPTRACK development status

## Phase 1 complete, awaiting review

React 19, TypeScript, Vite, Tailwind and Recharts power a responsive demonstration. The five hash routes support Pages refreshes under /Myreptrack/. Settings persist Dutch or English and light or dark mode locally. The provisional logo and generated gym image are bundled locally. Dashboard, plan selection, exercise filters, progress, measurements and administration use fictional examples. Selecting a workout only previews it.

## Run and verify

Use Node 24 and run `npm ci`, then `npm run dev`. Open the Vite origin at `/Myreptrack/`. To test the service worker, run `npm run build`, start `npm run preview -- --host 127.0.0.1 --strictPort`, then run `npm run smoke` in another terminal. Set CHROME_PATH if Chromium is outside /usr/bin/chromium.

Local lint, TypeScript, two Vitest tests and production build passed after clean installation. Chromium passed at 360 and 1280 px including workout preview, preferences, offline reload, filters, charts and navigation. The service worker precaches the shell. No offline workout storage exists yet. Physical Android/iOS installation, update behavior and a full accessibility audit remain unverified. npm reported deprecated ESLint 9 and transitive glob 11. Review upgrades before release.

GitHub Pages reports workflow mode. CI verifies pull requests and main. Deployment requires manual dispatch on approved main with publish enabled. No deployment tested or performed. Protect the github-pages environment with reviewers before release where available.

## Next steps

After approval, begin phase 2 with isolated Supabase migrations, invitation-only auth, roles, private storage and cross-user RLS tests. Verify EU region and free tier separately. No production credentials are required here. Later phases cover real training, Dexie persistence and sync, statistics, measurements and photos, Withings feasibility, backup restore, email delivery and release validation. Resolve assisted and unilateral calculation rules before implementing statistics. The original app remains untouched.
