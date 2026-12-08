# Template Studio Global ATS activation — release acceptance

Development baseline: 7 December 2026. PR #19 is a draft. This runbook is not permission to deploy.

## Supported V1 increment

- Immutable JSON manifest drafts; no executable HTML, JavaScript, remote images, or arbitrary template code.
- Admin-only fictional-data PDF previews, checked for PDF signature, <=1 MiB, A4/Letter geometry, 1–6 pages, selectable text, sample watermark and visible page boundaries.
- Global ATS only: selected immutable version applies section reordering, heading labels, accent and page size **without removing any canonical profile blocks**. Masked employer copies, historical PDFs and other output families remain on their own approved generation path.
- Separate append-only activation events with server-verified administrator, expected-event CAS and per-output advisory lock. Restore-built-in is a new event, not deletion or mutation.
- `STUDIO_RUNTIME_ENABLED` is a **server-only runtime flag**, default OFF. When OFF, recording a Studio selection changes neither existing nor newly generated PDFs.
- No client input, package entitlement, job, auth role, historical version or storage object is modified by selecting a Studio draft.

## Engineering acceptance

1. Quality/security CI green on exact reviewed commit, including schema, model and action tests.
2. Isolated PostgreSQL 17 rehearsal green on all **32 source migrations** (platform-only scheduler migration excluded from synthetic execution) and Studio concurrent-activation one-winner/one-stale-rejection test.
3. Real disposable Supabase Auth/Storage/optimized-Next.js browser E2E green for temporary-password onboarding plus administrator draft save, fictional preview, activation and restoration.
4. Render a same-data canonical ATS sample with both built-in and Studio versions; independently compare every candidate fact and review all pages at 2×, typography, image bounds and selectable PDF text. The fictional preview is not an approved master-asset pixel match.
5. Test generation of a new, authorized Global ATS PDF with the runtime flag OFF, then ON in a disposable backend. Confirm immutable `studio-v1:studio-draft-sha256-...` templateVersion, correct approved package, private storage, signed/authorized download and document history. Verify no change to the existing masked employer export.
6. Confirm rollback to built-in takes effect only for **new** documents, never overwriting previous document rows or objects.
7. Validate admin/client authorization and cross-client denial on real Supabase, including concurrent outdated browser tabs.

## Production hard gates

- Live project: `fzltowzpfrnuxxxrzuih`. Read-only baseline on 7 December: five active clients, 17 available document records, zero outstanding regeneration jobs; 15 recorded database migrations. These counts MUST be rechecked just before and after a release.
- Do not apply 31 source migrations to a production database with 15 recorded versions until official history is reconciled, schema equivalence is reviewed, ordered forward migrations are rehearsed, and the signed authorization record identifies the exact commit.
- First take and verify a **recoverable encrypted database AND private Storage backup** with an isolated restore. Never put candidate data, API keys, tokens or backup payloads in GitHub/ChatGPT logs.
- Confirm Vercel's already-existing Zevantaa project and `https://ats.zevantaacareers.com` domain; do not create or link a substitute project.
- Verify Auth redirects, invitations, password recovery, private bucket isolation, rate limiting, leaked-password protection and server-only worker tokens.
- Keep Germany package proposals inactive unless separately approved; preserve seven V1 package entitlements, eight V1 resumes and three V1 letters.
- Keep `STUDIO_RUNTIME_ENABLED=false` in production until all above checks are accepted. Enabling the switch is a separately reviewed release action.

## Recovery

1. Disable `STUDIO_RUNTIME_ENABLED` immediately and redeploy/restart the reviewed application configuration. All newly generated Global ATS documents revert to the built-in renderer without removing old documents.
2. Administrator may record a `restore_builtin` activation event, preserving event history.
3. Do not delete an activated draft, mutation history, candidate document or object. Do not roll back a stricter database migration blindly; use a reviewed forward repair.
4. If a migration or provider operation fails, stop, validate the confirmed encrypted restore point and follow the existing production rollback/recovery guide.

## Constraints

- This does not authorize any paid AI, paid parsing, payment gateway, new staff role, Germany entitlement or extra output.
- Template Studio activation for Domestic, GCC, Europass and cover letters remains unsupported; their saved design manifests are review-only until each family has an independently tested canonical-data-preserving adapter.
- A successful unit/SQL/preview test is **not** proof of complete authenticated production operations.
