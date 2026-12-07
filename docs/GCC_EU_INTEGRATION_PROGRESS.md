# GCC document mapping and EU photograph consent — 7 December 2026

Continued `f859644` on `feature/final-onboarding-experience`. Read the latest [PR #19 review](https://github.com/Zevantaa/zevantaa-resume-builder/pull/19#issuecomment-7469579473), the Stage 2 regional report, and regional HTML sources in `C:\Development\zevantaa-design-references`: `aaradhayay_gcc_resume.html`, `aaradhayay_cover_letter_relocation.html`, and `aaradhayay_europass_cv.html`. Their fictional facts are presentation references, never candidate data. The static relocation source's immediate relocation/visa sponsorship claims are deliberately not copied. The EU photo is an explicitly requested optional addition, not a claim that the static reference already specified its geometry.

## Completed

- `gcc-confirmed-details.ts` maps the three saved GCC mobility fields to source-labelled text. Six destination codes become readable country names. Blank/unknown values are omitted. `gcc-resume.ts` includes them in the existing conditional regional grid. `cover-letters.ts` includes them only in the International Relocation letter, only when the assigned package also entitles the GCC resume. Each letter fact retains its source path. No inferred visa, sponsorship or work-rights sentence is generated. Existing seven-package/letter rules remain unchanged; standalone GCC still does not acquire cover letters.
- EU-specific `photoConsent` and `photoFileId` are strictly parsed in `regional-intake-validation.ts`. The regional editor displays a separate opt-in checkbox for the current uploaded photograph. No default consent, and GCC consent cannot satisfy it. Optional upload is available for existing EU packages through the same validated 2 MiB private regional portrait path. The existing internal `gcc-profile-photo` purpose/pointer is reused; no public URL, extra bucket, duplicated photo store or new package is introduced.
- `loadTrustedEuPhoto` checks persisted EU consent and exact current file ID, then reuses the existing private owner/purpose/bucket/key/size/MIME/signature/decoded-image checks. It rechecks consent, photo and career revision after loading. Missing, corrupt, unauthorized or concurrently replaced/revoked images are safely omitted. `persistent-document-service.ts` calls it only after package authorization. `european-resume.ts` also requires matching file-specific EU consent and an in-memory PNG URI; renderer rejects remote/file image URLs. The optional 80 x 100 pt portrait sits in the personal-information rail.
- Existing revision-bound final confirmation and queue/publication guards still control generation. Photo replacement advances the revision, cancels stale work and invalidates previous confirmation; no stale photo publication is enabled. Immutable document/file versions and historical private objects are retained. Template implementation metadata advances to `regional-consent-2026-12-07.1`; existing metadata is not rewritten.

## Forward-only migration

Schema/SQL increment: `2884645`.

`supabase/migrations/20261207021711_europass_photo_consent.sql` was generated using the official cached Supabase CLI. It follows both Germany migrations and all prior regional/onboarding migrations. It adds nullable `candidate_profiles.eu_photo_consent_at` and a private trigger function. Consent requires the exact owned, available, private current file and an entitled EU package. Replacement clears EU consent/file binding; removing and restoring the package cannot restore consent. Consent changes saved through the existing locked revision-checked RPC advance the career revision; identical saves are idempotent.

No backfill of consent, account changes, grants to browser roles, package activation, Storage policy change, document deletion or object overwrite. **Not applied to production.** Apply schema before dependent code only under a separately authorized release. Application rollback can retain this additive schema and stricter consent invalidation; do not remove data or rewind migration history. Emergency photo disablement should omit EU rendering while preserving current and historical records; further SQL changes require a reviewed forward repair.

## Validation

- **513 tests passed**, zero failed/skipped (`output/regional-full-tests.log`). Focused source-to-PDF tests cover both short and extensive fictional profiles, correct mapping/omission/provenance, unchanged letter entitlements, real selectable PDF text, image presence/absence, consent mismatch, remote URI denial and independent GCC/EU consent.
- Private loader tests reject wrong owner, public bucket, wrong path, superseded file, missing consent and revision/photo/revocation races. Persistent-delivery service tests verify EU loader invocation only with EU consent, safe missing-photo fallback and retained prior versions; database/Storage clients in those tests are simulated, not live Supabase.
- ESLint, TypeScript no-emit, final Next.js production build, secret scan and diff check passed. Production-only and full npm audits: **zero vulnerabilities**. No dependency changes. Logs: `output/regional-build.log` and `output/regional-delivery.log`.
- Isolated PostgreSQL 17 rehearsal passed **28 application migrations** (29 total; platform Cron/Net/Vault migration excluded). EU SQL fixture verifies ownership, current-file binding, saved timestamp/revision, duplicate-save idempotency, replacement, revocation, package removal/restoration, stale save and historical document/file preservation. Two independent sessions verify a consent save waiting behind photo replacement returns stale. Existing Germany confirmation, lease and publication races still pass. Evidence: `output/regional-sql.log`, `tests/eu-photo-postgres-fixture.sql`, `scripts/test-onboarding-postgres.mjs`. Auth/Storage schemas here are minimal synthetic fixtures, not real platform E2E.
- Eight PDFs / **23 pages** rendered to PNG; all pages passed A4/text-boundary checks, zero out-of-bounds text items. Representative GCC metadata, relocation letter, EU photo header and extensive final page inspected visually. Short fixtures retain deliberately long URLs/titles and substantial supplied content; they are not forced to one page.

| Output | Short pages | Extensive pages |
| --- | ---: | ---: |
| GCC resume | 2 | 5 |
| International Relocation letter | 1 | 1 |
| EU resume with photo | 2 | 5 |
| EU resume without photo | 2 | 5 |

EU extensive final-page occupancy is **0.314**, identically with and without photo, and remains a visual-polish issue. The page contains supplied certification/project/community facts; none were removed to improve a page-count metric. GCC extensive final-page occupancy is **0.388**. This report does not claim complete master fidelity or certify absence of every interior overlap based on text geometry alone. Existing synthetic-photo PDF.js standard-font-data and Node typeless-package warnings remain.

Reproduce synthetic artifacts:

```powershell
$env:REGIONAL_QA_ARTIFACTS = '1'
node --test tests/regional-output-integration.test.mjs
node scripts/render-pdf-visual-qa.mjs output/regional-qa/pdf output/regional-qa/png
Remove-Item Env:REGIONAL_QA_ARTIFACTS
```

PDFs, PNGs and `visual-qa-report.json` are ignored local artifacts under `output/regional-qa/`.

## Changed-file inventory

- Regional UI/data: `src/types/regional-intake.ts`, `src/app/client/regional-intake/page.tsx`, `src/features/client-portal/{client-intake-form.tsx,client-intake-service.ts,client-regional-intake-editor.tsx,regional-intake-validation.ts}`.
- Document runtime: `src/features/document-generation/{gcc-confirmed-details.ts,gcc-resume.ts,cover-letters.ts,european-resume.ts,gcc-photo-service.ts,persistent-document-service.ts,template-version.ts,pdf/pdf-model.ts,pdf/render-pdf.ts}`.
- Rehearsal/tests: the migration above, `scripts/test-onboarding-postgres.mjs`, `.github/workflows/onboarding-postgres-rehearsal.yml`, `tests/{eu-photo-postgres-fixture.sql,regional-output-integration.test.mjs,doc-10-gcc-resume.test.mjs,doc-13-persistent-delivery.test.mjs,rel-01-migration-reconciliation.test.mjs}` and this report.

## Release status

PR stays draft. Real authenticated isolated Auth/Storage/browser E2E, existing-client transition/recovery, remaining regional visual fidelity and secure Template Studio publishing remain release gates. Germany proposals remain inactive. No production Supabase query or mutation, production migration, merge, deployment, secret change or Cron operation was performed. Local success is not production verification.
