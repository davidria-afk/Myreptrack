# Account environment

Use an isolated development project with synthetic accounts only. No project linking, remote pushes, database resets or public deployments are needed to run tests.

## Local checks

Use Node 24, Docker, the Supabase CLI (3.6.0), Deno 2 and Chromium. Run these commands from the repository root.

```sh
npm ci
npm test
supabase start -x realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
deno check --no-lock --node-modules-dir=manual supabase/functions/accounts/index.ts
node tests/local.mjs
```

The SQL suite uses PGlite with stand-ins for Supabase schemas and roles. The integration script checks the local API address, uses transient synthetic accounts, intercepts email locally in Mailpit, runs the accounts handler with Deno on loopback and uses a separate Vite server on 5185. It requires a disposable local stack with no real SMTP provider. Set CHROME_PATH if Chromium lives outside /usr/bin/chromium. Leave ports 54321–54324 and 8799 available. Keep local credentials out of logs.

## Interactive development

Without both variables the app runs the public synthetic demo if neither is set, or reports a configuration error if only one is set. Use an ignored .env.local with VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for the local API and its publishable key. Never put a privileged key in Vite, Pages or version control.

Start Vite on 127.0.0.1 port 5173. For account administration serve the accounts function in the local Supabase runtime with APP_URL set to http://127.0.0.1:5173/Myreptrack/ in the function environment. Use the same exact path for Auth callbacks. Supabase supplies SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to the function. The handler validates each bearer token with Auth and reads roles from the database, never from client metadata.

For initial setup invite one synthetic user from the trusted local Auth console. Before accepting the link, provision the verified invitee UUID once from a privileged SQL session using the statement below. Replace the placeholder only after checking the project and user identity.

```sql
insert into public.members(id,role) values ('<verified-auth-uuid>', 'admin');
```

Further invitations go through Settings → Administration. A successful Auth invitation provisions a member with a private profile. Retry a failed provisioning step before accepting the invite. Existing roles and blocks survive resends. Blocking denies application data immediately through RLS, even when Auth still has a session. The last active administrator must promote a successor before leaving. Admins cannot remove other admins through the app. Keep both photo buckets private and use paths beginning with the signed-in user UUID followed by a slash.

## Release gate

Before any remote change, review migrations and existing policies on a separate test instance. Disable public signup, anonymous sign-in and unrelated providers, enable email confirmation, require at least 12 characters and allow only exact callback URLs. Check the trusted Pages origin, since other apps on the same origin can access browser storage. Verify email delivery, expired links, recovery, storage ownership, account deletion and permissions with test accounts. Supabase refuses deletion of users who still own storage objects. Provide a server-controlled purge before enabling real photo uploads. Production needs explicit approval, protected function configuration and a configured frontend build. The Pages workflow tests the demo first. A manual production dispatch requires the public sb_publishable_ key in publishable_key and checks live Auth settings before rebuilding the account app. Never enter private keys or access tokens in workflow inputs.
