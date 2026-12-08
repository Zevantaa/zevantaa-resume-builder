# PR #19 — Release completion execution contract

**Scope:** Finish the post-PR16 onboarding, Germany, GCC/Europass, Template Studio and premium UI work before controlled production release. Head after the Studio preview increment: `8054ec7` (verify latest SHA before starting). Repository: `Zevantaa/zevantaa-resume-builder`, branch `feature/final-onboarding-experience`, PR #19 to `develop`.

**Non-negotiable:** No production changes to `fzltowzpfrnuxxxrzuih` while this PR is draft. No direct migration application, permission widening, file deletion, history rewrite, fake ATS floor, invented visa/work/career facts, or unapproved Germany package activation. Production has existing client files and generated documents. Use synthetic fixtures and isolated test backends only.

## Implemented and verified

- Temporary-password gate, linked-client onboarding, review, region intake and revision-bound explicit confirmation; private download, queue and publication guards.
- All original 7 package grants preserved, 11 original output types; Germany proposals disabled by default.
- Germany bilingual Lebenslauf/Anschreiben, timeline/gap/consent, versioned generated files and German/English measured ATS scoring; GCC mobility and optional independent EU photograph consent.
- Template Studio typed inert draft schema; immutable admin draft persistence SQL and JSON UI, now fictional-data PDF preview/validation (page count, A4/Letter size, selectable text). **Preview is not publication.**
- Synthetic PostgreSQL 17 migration/transaction rehearsal, GitHub quality/security workflows. **Not** a full Supabase Auth/Storage E2E test.

## Remaining engineering work (priority order)

### P0 — Studio actual publication and runtime binding
1. Implement safe field-mapping UI over the allowlisted design DSL and a real-candidate compiler using *only* canonical reviewed `DocumentData`; it must never inject fictional preview facts into client documents. Missing required real data rejects the output, never inserts placeholders.
2. For each draft, require recorded validation of both representative fictional PDF and source/field coverage. Add immutable validation evidence and a separate activation/version ledger, with strictly admin-only RPC, compare-and-swap version checks and atomic rollback.
3. On new document job claims, pin approved active Studio version with immutable fingerprint. Render only the pinned version for retries; keep the existing app template as default while no Studio version has been approved. Preserve all previous private PDF versions and original package entitlements. Publication must recheck revision, lease, approval and template fingerprint. Add simultaneous publish/rollback/claim tests.
4. No arbitrary HTML, CSS, JS, remote fonts/assets or executable React components. Generic DOCX/HTML import requires a separately validated safe adapter and is **not** a raw file-to-live-template feature.

### P0 — Authentic ATS outcome enforcement
1. The present 93/non-decrease display is an honest *review indicator*, not proof that every new output passes. No artificial score clamping.
2. Define comparable original/generated scoring version by locale, score the actual rendered/searchable bytes and use the gate *before* customer-facing success. A failed target cannot be presented as accepted quality; preserve results and send for explicit revision, without replacing an earlier acceptable PDF.
3. Test genuine measured <93, >93 but below original, missing original, version mismatch, recoverable scoring error and equal-to-original outcomes. Do not fail covered-letter types for not having resume scores.

### P0 — Real authenticated testing
1. Use a disposable, separately identified non-production Supabase Auth/Storage backend or fully isolated local Supabase containers; never test the feature migration on production first. Verify API project identity before test writes and use synthetic email inboxes.
2. Exercise temp password→change→session refresh; admin account/package assignment; PDF/DOC/DOCX upload; extraction/review; all entitled regional form paths; explicit confirm; generation, score, download; replacement resumes/photos and consent revocation; client/client and client/admin isolation; multitab races; concurrent job claims/leases.
3. Verify 7 frozen package entitlements, disabled Germany by default, preview/studio draft and active-only admin authorization, RLS/private storage paths and denied direct RPC usage. Capture sanitized test output and redacted evidence.

### P1 — Visual, usability and references
- Fix Europass extensive-history sparse last page (previous measured occupancy 0.314) without deleting candidate facts or reducing body text below legibility.
- Complete mobile, keyboard, screen-reader, reduced-motion and loading/error QA on real authenticated pages. Preserve visual brand and premium UX.
- Compare outputs to *matching-data* official master references before claiming fidelity. Technology & Startup paired master HTML/PDF and per-file approvals are still unverified/missing. Europass wordmark permission must be confirmed.
- Obtain explicit design/entitlement approval before enabling Germany or any previously unapproved package combinations.

### P0 — Release preparation (only after other gates)
1. Reconcile all repository migration hashes/versions with live migration history without replaying historical manually applied SQL. Verify a recoverable database **and private Storage** backup in an isolated restore. Inventory existing active clients/files/documents.
2. Rehearse paused-worker schema→app transition and reviewed forward repair; existing clients must explicitly reconfirm after onboarding guard deployment. No code-only rollback assumption.
3. Finish all CI checks, authenticated E2E and human visual acceptance. Obtain explicit release authorization, then merge feature→develop→main using normal review gates and deploy in controlled order. Record deployment SHA, migrations, counts, worker status and post-deploy smoke-test evidence.

## Codex execution instructions

Use the checked-out `feature/final-onboarding-experience` branch. Read the latest PR comment, this file and reports under `docs/`. Work in sequential, independently reviewable commits: Studio real data adapter, Studio version activation/rollback, job version binding, ATS acceptance, UI/visual QA, authenticated isolation QA, release readiness. Do not ask to enable unapproved packages. Run `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run security:secrets`, and dependency audits; verify GitHub Actions plus isolated PostgreSQL rehearsal. After each increment, update this evidence document and PR with specific verified results and remaining blockers. Do not assert authenticated E2E was run unless a distinct authorized backend and genuine browser session were used.

**Production release status: BLOCKED until every P0 gate above has evidence.**
