# Generated PDF ATS runtime remediation

7 December 2026. Branch `fix/generated-ats-runtime`, based on freshly fetched `origin/develop` (`0975a67`). No production queries, mutations, queue resets, migrations or deployment were performed during implementation.

## Defect and fix

The extractor previously mapped every unknown PDF exception to `corrupt-file`. The assessment service completed those failures as terminal `unavailable`, bypassing the existing bounded retry RPC. Production evidence supplied by the operator identifies 14 available PDFs with this finding, one attempt and no retained error code. This evidence does not identify the original exception because the old code discarded it.

PDF.js is now external to the Next.js bundle. File tracing includes its worker and optional native canvas packages. Actual InvalidPDFException and PasswordException remain content failures. Explicit application limits use a dedicated exception; generic RangeError, import, dependency, worker and other unknown PDF runtime errors throw a sanitized infrastructure error. The assessment service sends `extraction-runtime-failed` through the existing failure RPC (three-attempt limit, two-minute delay, six-minute lease). No assessment schema or scoring algorithm change is needed.

Generated assessments require an available, unarchived, unmasked generated document matching both candidate and exact source file. Files must be private, available, unarchived, in the expected private bucket, and have the expected purpose. Downloaded byte buffers are cleared even when extraction throws. Existing claim and completion RPCs retain active-account eligibility, lease enforcement and duplicate protection. This does not change historical document access.

## Reproducible validation

Run `node scripts/test-built-ats-runtime.mjs`. The harness sets fictional Supabase credentials and a localhost URL before building, generates fictional examples, checks the automation route's deployment trace, starts `next start`, and invokes the authenticated built automation route. A localhost HTTP substitute supplies queue metadata and actual PDF bytes. No test endpoint is added to the application. The resulting local `.next` build contains test configuration and must never be deployed; a release requires a fresh build with its intended environment.

The eight normal-profile PDF results were: Global 88; Domestic 1 73; Domestic 2 88; Domestic 3 73; Domestic 4 83; Domestic 5 73; GCC 91; European 85. Each extracted two pages and completed as ready. These are fictional fixture scores, not production scores. The harness also checks document eligibility rejection, lease propagation and an empty queue after consumption. Unit/service tests inject worker/dependency/runtime exceptions, InvalidPDFException and PasswordException and assert sanitized retry rather than completion.

## Risks and release gate

Validation: 447 regression tests passed; ESLint, TypeScript, production build and secret scan passed; production dependency audit reported zero vulnerabilities. Final built-artifact invocation (`node scripts/test-built-ats-runtime.mjs --existing-test-build`) exited 0 with eight ready assessments and both tracing assertions passing. The first sandboxed build could not fetch Google Fonts; the network-enabled build succeeded. Evidence logs are local ignored files `output/ats-built-runtime.log` and `output/ats-tests.log`.

Local built-runtime testing uses installed dependencies; the trace assertions prove worker/runtime inclusion but are not a Vercel deployment test. Native dependencies must be resolved for the deployment operating system by its normal locked install. Existing SQL retry/lease semantics are preserved; real concurrent Postgres transactions were not rehearsed by the HTTP substitute. Unknown parser exceptions now exhaust bounded retries instead of prematurely declaring candidate content invalid. Scores and their algorithm version are unchanged.

Existing terminal unavailable rows remain untouched and will not retry automatically. After review and deployment validation, a separately authorized, narrowly scoped recovery is required for affected assessment rows, preserving file IDs, document versions and uniqueness. Do not regenerate PDFs to repair assessments. Confirm current document eligibility again before recovery.
