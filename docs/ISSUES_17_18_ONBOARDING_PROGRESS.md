# Issues 17/18 and Draft PR 19 — implementation evidence

## Release-review follow-up

The latest release review was read. Real staging remains blocked by denied Supabase development-branch access. Added a production-rejecting staging preflight, authenticated preview identity endpoint and pinned Playwright first-login/multi-tab test. These tests are prepared; no real staging migration, Auth/Storage E2E run or screenshot is claimed. Setup, evidence boundaries and remaining matrix: `docs/STAGING_E2E_PR19.md`.

7 December 2026. Branch: `feature/final-onboarding-experience`, continued from `1a53c56`. No production deployment, migration application or queue mutation.

## Implemented locally

- Central client authorization now rejects temporary-password sessions from server actions as well as pages. Only the password-change action/page explicitly allow that state. Session refresh must succeed before proceeding; failures provide a new-password sign-in recovery link.
- Guided upload → processing → source review → package regional questions → explicit generation confirmation. Client layout redirects unfinished deep links and restricts navigation to onboarding tasks. The proxy overwrites its routing header. Downloads independently query the persisted confirmation gate before accessing private Storage.
- Final confirmation binds the authenticated client, career revision, source ID, photo ID and package. Server rechecks plus a locked SQL transaction prevent stale tabs confirming a replaced file or changed package. Existing client-confirmed and legacy reviewed sources still require a new explicit final attestation. Existing profiles without source-processing/review evidence need support; no fabricated completion is backfilled.
- Regional validation requires target market/title; GCC nationality, visa/work status, notice and a saved language; EU mother tongue, work authorization and CEFR. Unknown/not-applicable answers are permitted as explicit candidate facts. New CEFR rows have no preselected A1 assertion. The server rejects changes to unentitled regional sections while allowing unchanged historical sections after package changes.
- Regional save no longer launches generation. The migration gates enqueue, job claiming and atomic document publication. Replacement photos revoke photo consent and advance the snapshot revision, preserving source review and previous files/documents. Because the existing engine uses a single career revision, reconfirmed photo changes can regenerate all entitled outputs; output-specific photo revision optimization remains pending.
- All 15 logical market combinations are represented without granting new packages. Germany combinations and GCC+EU alone remain unavailable: the frozen catalog does not approve those mappings. Germany draft master sources remain unchanged and disabled.
- Client and admin comparison screens display the real 93/non-decrease quality result and truthful missing-input/revision-required states. Scores, algorithm version and assessment records are unchanged. Labels say generated rather than implying measured improvement.
- Responsive onboarding progress and admin action centre use real persisted state. The Template Studio library lists curated implementation/reference metadata. It does not execute uploaded code or publish templates.

## Migration and release order

New unapplied migration: `supabase/migrations/20261207001554_client_onboarding_confirmation_gate.sql`. Additive confirmation columns, service-role-only RPCs, photo consent/revision triggers, queue and publication guards. No account/file/document deletions. Existing clients must explicitly reconfirm; null confirmations are not silently grandfathered.

The migration depends on all prior schema including regional intake, source-processing confirmation, entitlement and document lifecycle functions. Rehearse on an isolated restored database before application; verify function signatures, grants, source review evidence, simultaneous profile saves/claims/publication, and historical-account usability. Pause processing for the eventual authorized schema/code transition; apply migration before dependent code. Rollback requires the previous function definitions and removal of the new guard triggers in a reviewed forward repair; rolling back application code alone leaves the stricter database gate active. Never drop candidate data or replay historical migrations.

## Validation and limits

461 regression tests passed in the implementation run. Added state transition, approved/unapproved combination, stale revision/source/photo/package, explicit-consent, database race rejection and blocked-private-download coverage. Existing quality gate tests remain unchanged. Lint, TypeScript, local production build and secret scan passed. The audit initially found two advisories; only cross-spawn (7.0.6 to 7.1.2) and nested minimatch (11.0.9 to 11.0.10) lock entries changed. npm ci and the resulting audit reported zero vulnerabilities, followed by a passing full test/build cycle. Local logs are ignored under `output/onboarding-tests.log`.

PostgreSQL 17 was located outside PATH. An isolated localhost cluster successfully compiled all application migrations, including the new migration; the platform-specific Cron/Net/Vault migration was explicitly skipped. Auth and Storage used minimal synthetic fixtures. SQL assertions passed for temporary-password/cross-account denial, zero queue before confirmation, six entitled Domestic resumes after confirmation, duplicate idempotency, stale-revision rejection and claim blocking. Browser RPC execution is denied. This is not a full Supabase platform rehearsal or concurrent multi-session test. The isolated server was stopped afterward. No staging email, multi-tab session, real upload/extraction/confirmation/download flow, screenshot review or production verification is claimed. The draft must not be merged or deployed on the basis of unit/build success.

## Remaining before completion

1. Isolated database rehearsal, including previously existing clients and interrupted jobs; authenticated staging E2E with invitation and temporary-password paths, concurrent tabs, file replacement and all package outputs.
2. Full regional source fidelity: GCC 2 MB photo constraint and geometry, complete conditional residence/licence questions, EU optional photograph and regional letter pairing; reconcile exact v4 reference requirements without inventing fields or facts.
3. Germany approved package mapping, adapter/renderer and localized versioned ATS scoring. Draft sources alone do not authorize launch or imply fidelity.
4. Template Studio immutable draft/validate/safe-preview/publish/rollback lifecycle. Library integration is read-only; generic upload/compiler/publishing is deferred until P0 safety gates pass.
5. Authenticated responsive/keyboard visual QA, richer admin filters/drawer, and end-to-end acceptance. Existing ordinary password-recovery behavior still returns to login; direct invitation-to-onboarding session continuity needs authenticated verification.

**Release status: blocked, PR remains draft.** The next required environment is an authorized Zevantaa staging Supabase environment with real Auth/Storage. A read-only list_branches request for fzltowzpfrnuxxxrzuih was denied by the connected Supabase account. Production must not be used as the migration rehearsal.
