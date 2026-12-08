# PR 19 staging setup and authenticated E2E

Read release review comment `https://github.com/Zevantaa/zevantaa-resume-builder/pull/19#issuecomment-7468233983` before operating. Production reference `fzltowzpfrnuxxxrzuih` is forbidden as a test target. No production data or private object bytes are needed; use synthetic fixtures.

## Current evidence

The connected Supabase account denied `list_branches` for the Zevantaa parent project. No staging branch was created, no staging ID is known, and migration `20261207001554_client_onboarding_confirmation_gate.sql` was not applied during this increment. The existing Vercel PR preview is not proof of a staging database connection. No authenticated E2E pass, screenshot or concurrent-session result is claimed.

Four executable safety tests cover production rejection, allowed preview hosts, branch ancestry, deployed project/commit matching and identity endpoint authorization. `playwright test --config playwright.staging.config.ts --list` discovers the temporary-password/multi-tab/reload test. The live preflight exits BLOCKED with missing configuration. This is an expected denial, not a successful E2E run.

Validation of this increment: 465 regression tests passed; lint, TypeScript, production build and secret scan passed. Installing the pinned Playwright 1.65.2 development dependency reported zero audit vulnerabilities. Browser E2E was not executed and no migration was rehearsed in this turn.

## Operator prerequisite

Reconnect Supabase using the Zevantaa account with development-branch permissions on the parent project. Then inspect existing branches and use/create an isolated non-default branch owned by Zevantaa. Supabase branches have their own credentials and do not contain production data by default. Any branch compute cost must be accepted before creation. Do not include production data, activate inherited scheduler/webhook jobs, or reuse production SMTP/worker secrets.

Official reference: https://supabase.com/docs/guides/deployment/branching . Verify current branch settings rather than assuming Auth secrets were copied.

## Setup sequence after access is restored

1. Record the actual branch project ID and verify its parent and non-default status through the Management API. Inspect copied migration history and schema; never fabricate history or replay already-applied SQL. Rehearse the new migration only after its prerequisites and current stage are established.
2. Verify real Auth, private Storage buckets, RLS and grants. Seed fictional admin/client accounts through the approved application flow. Use a controlled test inbox named `zevantaa-e2e-<run>@...` or `mailbox+zevantaa-e2e-<run>@...`; ordinary account names are rejected. Do not email real candidates. Prepare fresh temporary-password users for each run because the test intentionally changes their passwords.
3. Configure only the Zevantaa feature-branch Vercel preview with staging Supabase credentials, staging worker/rate-limit secrets, `DEPLOYMENT_ENV=preview`, and the dedicated `ZEVANTAA_STAGING_E2E_TOKEN`. Keep main and production environment variables untouched. Build a fresh preview so public Supabase configuration is compiled correctly.
4. Supply the following names in the operator process environment, never committed files or terminal transcripts:
   - `ZEVANTAA_STAGING_PROJECT_REF`, `ZEVANTAA_STAGING_APP_URL`, `ZEVANTAA_STAGING_COMMIT`
   - Zevantaa-scoped `SUPABASE_ACCESS_TOKEN`
   - `ZEVANTAA_STAGING_E2E_TOKEN` (at least 32 characters; separate from production)
   - `ZEVANTAA_STAGING_CLIENT_EMAIL`, `ZEVANTAA_STAGING_TEMP_PASSWORD`, `ZEVANTAA_STAGING_NEW_PASSWORD`
5. Run `node scripts/staging-preflight.mjs`. It accepts only a distinct Supabase branch of the Zevantaa project and a clean Zevantaa Vercel preview origin. It verifies the deployed application's actual configured Supabase origin and commit before any browser test writes. Preview deployment protection must permit this authenticated request; do not weaken production protection.
6. Install the browser for the pinned test tool with `npx playwright install chromium`, then run `npx playwright test --config playwright.staging.config.ts`. Browser installation has not been performed while staging is blocked. Traces/video/automatic failure screenshots are disabled to avoid recording credentials or cookies. The intentional post-password screenshot contains synthetic onboarding only.

## Test coverage still required

The initial browser spec covers temporary-password login, password replacement, same-session continuity, second-tab dashboard denial and reload. It is prepared, not executed. Add and run the remaining scenarios against verified staging: real invite delivery/activation, PDF/DOC/DOCX upload, extraction and editable facts, package regional forms, explicit confirmation, every entitled output, genuine document-linked ATS scores and downloads, independent-user isolation, replacement documents/photos and concurrent database transactions. Preserve fixture IDs and counts in a redacted evidence report without passwords, tokens or candidate text.

Do not label a passing first-login test as completion of that matrix. No Germany enablement or Template Studio publishing should precede the release review's P0 staging gates.

## Recovery

Stop only staging workers/tests on failure; retain synthetic document versions and sanitized evidence. Restore/recreate only the verified disposable staging branch through official tooling if required and authorized. Never execute the production release script for this rehearsal. The new migration's guards remain active after a code rollback; rehearse a reviewed forward repair on staging before any future production plan. Keep PR 19 draft.
