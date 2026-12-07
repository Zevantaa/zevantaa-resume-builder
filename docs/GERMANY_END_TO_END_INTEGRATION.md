# Germany integration evidence — 7 December 2026

Continues `0ff742b` on `feature/final-onboarding-experience`, following [the latest review](https://github.com/Zevantaa/zevantaa-resume-builder/pull/19#issuecomment-7468851030). Schema/parser increment: `b328f72`. Germany is integrated locally but remains disabled. PR #19 remains draft; production project `fzltowzpfrnuxxxrzuih` was not queried or modified. No deployment, merge, production migration or scheduler operation.

## Implemented paths

- `src/features/client-portal/germany-intake-validation.ts`, `germany-intake-fields.tsx`, regional editor/action/service and regional page: strict bounded Germany parser, explicit English/Deutsch selection, verified regional facts, current-photo consent, gap review and authored application-letter details. Facts remain in the authoritative regional profile. No invented translations, authorization claims or gap explanations.
- `onboarding-state.ts` and `onboarding-service.ts`: standalone Germany readiness does not require unrelated global questions. Combo readiness retains its base package requirements. Save is separate from explicit final confirmation. Revision, source and photo snapshots are checked under database locks; changing them requires review again.
- `src/features/document-generation/approved-package-service.ts` and `package-routing.ts`: server-loaded active package approval, denied by default. Seven existing package grants and original eleven-output catalogue remain unchanged. Standalone Germany permits two outputs; approved combinations add exactly those two to their existing base package. No proposal is activated by this work.
- `persistent-document-service.ts`, `document-regeneration-service.ts`, `pdf/pdf-filename.ts`, `template-version.ts`: Germany uses the existing private photo loader, authenticated worker, storage upload/readback and atomic publication. Preserves lease checks, immutable keys, revision/version records and historical files. Overlong letters fail with an actionable code instead of truncation.
- `client-document-access.ts`, `download-client-document.ts`, dashboard service/view/page, document workspace and intake/profile UI: approval-aware visibility, private download authorization and a post-download Germany revision/confirmation recheck. Anschreiben appears with letters; output counts reflect the entitled package. Existing upload validation is reused for optional Germany photographs.
- `document-ats-assessment-service.ts`, comparison service/card: claimed algorithm version selects the real English or German scorer. Generated and original assessments are linked to their actual document/source file and compared only within the same algorithm version. Letters are not resume-scored. Measured scores and quality-gate semantics are unchanged.
- `germany-pagination.ts` and `render-germany-document.ts`: bounded, measured reflow moves whole employment entries to balance the last pages only when page count is unchanged and occupancy improves. No deleted facts or smaller font workaround.

## Migrations and compatibility

Apply only after all earlier migrations and the existing `20261207001554_client_onboarding_confirmation_gate.sql`, in this exact order, when separately authorized:

1. `supabase/migrations/20261207013007_germany_output_types.sql`: additive output/package/family enums. Commit this migration before using its enum values.
2. `supabase/migrations/20261207013028_germany_intake_and_publication.sql`: review bindings, eight disabled package proposals, readiness/entitlement/save/confirmation/publication guards, ATS algorithm constraint and claim result extension.

The second migration depends on the existing regional profile, queue, file/document lifecycle, account linkage and onboarding functions. RPC signatures/grants are preserved except the explicitly recreated ATS claim result gains `algorithm_version`; the updated worker consumes it. New RPCs are service-only, with authenticated client ownership established by server actions and rechecked against account links. No browser direct grant is added. No account, candidate, file, historical document or storage-object deletion is included.

The SQL rehearsal exposed an old revision-invalidation behavior that carried unentitled queued outputs into a changed package. The new trigger cancels old-revision work with a recoverable `profile-changed` reason; explicit fresh confirmation queues only current entitlements. Existing completed history is retained.

Before any eventual rollout: reconcile actual migration history without replaying manually applied migrations; verify recoverable backup, existing-client/source-review compatibility and paused-worker transition. Existing clients require explicit reconfirmation under the earlier onboarding migration. Schema ahead of old code can halt generation; application rollback alone does not undo database gates. Recovery is disable Germany approvals, stop new claims, retain all files/history, and apply a reviewed forward repair of functions if needed. Do not drop enum values, reset data or remove candidate records to roll back.

## Validation evidence

- Full suite: **497 passed, zero failed/skipped** (`output/germany-integration-tests.log`).
- ESLint, TypeScript no-emit, final production Next.js build, secret scan and diff check passed. Full and production-only npm audits reported **zero vulnerabilities**; no dependencies added. Build log: `output/germany-final-build.log`.
- `node scripts/test-onboarding-postgres.mjs`: isolated PostgreSQL 17 fixture on localhost only; compiled **27 application migrations** of 28 total, excluding the platform Cron/Net/Vault migration. Minimal Auth/Storage schemas are synthetic fixtures. This is not a full Supabase platform or authenticated browser test.
- SQL assertions: disabled defaults, unchanged existing grants, cross-account and stale source/photo/revision rejection, gap review, exactly two idempotent jobs, private publication, wrong/expired lease rejection, immutable versions, matching locale ATS provenance, revoked-approval denial. Independent concurrent sessions verified duplicate confirmations, disjoint claims, lease recovery and a stale confirmation blocked behind a profile-update lock. Evidence: `output/germany-sql.log`, `tests/germany-postgres-fixture.sql`.
- Service tests execute actual English/German PDF generation and extraction through persistent delivery with simulated Storage/database clients. Verify approval denial, two outputs, no duplicate rerun and revocation. Pure access tests cover wrong candidate/revision, superseded files, public bucket and incorrect path. These tests are not evidence of real Storage RLS enforcement.
- Nine synthetic PDFs, **13 pages** rendered to PNG. Both locales: short/normal/extensive resumes **1/1/3 pages**, letters **1 page**; long-header/consented-photo example **1 page**. All pages pass A4/text-boundary checks with zero out-of-bounds text items. Representative pages visually inspected, including final extensive pages 2–3. Extensive occupancy now **0.805 / 0.602 / 0.513**, improved from final-page **0.303**, without omitting career facts. One-page letter overflow remains a tested refusal.
- Existing Node typeless-package and synthetic-photo PDF.js standard-font-data warnings remain; no clean-log assertion.

Reproduce local PDF evidence using the commands in `GERMANY_RENDERER_PROGRESS.md`. Artifacts: `output/germany-qa/pdf/`, `output/germany-qa/png/visual-qa-report.json`; ignored, synthetic and regenerable. SQL rehearsal refuses remote hosts and verifies the dedicated fixture data directory. Its CI workflow uses a disposable PostgreSQL 17 container without Supabase credentials.

## Remaining release gates

Germany entitlement/design approval remains a product decision; all eight proposals stay inactive. The committed masters remain draft, and this work does not fabricate final design acceptance. Full master fidelity, optional signature details and proficiency-label polish still need review.

Authenticated real Auth/Storage E2E remains unverified: temporary-password session transition, real upload/extraction, browser editing/confirmation, real RLS/private downloads, replacement documents and existing-account compatibility must run against an authorized isolated backend. A successful synthetic SQL rehearsal and local build do not satisfy that gate. No paid staging branch or production test was substituted.

GCC/Europass follow-on fidelity, secure Template Studio publishing/rollback and broader authenticated premium UI review remain separate PR release gates identified by the reviewer. Keep PR draft; do not merge or deploy on this report alone.
