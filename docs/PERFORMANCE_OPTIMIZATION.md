# Zevantaa ATS — Performance Optimization Program

## First engineering pass
This branch introduces three scoped changes that preserve authorization and document correctness.

1. **Onboarding status parallelism.** Once the linked client profile is loaded, the source-processing status, source-review status, package approvals and regional deferral are fetched concurrently. The country-specific Germany and GCC checks are also concurrent. The same validation rules still determine onboarding stage and eligibility.
2. **Request-scoped profile-link deduplication.** `resolveLinkedClientProfile` uses React's request-level `cache`. This shares repeat calls in one server render, but does not cache between users, requests, sessions or navigation requests. The trusted linked profile is always determined from the authenticated session.
3. **Streaming ATS comparison panel.** The overview loads the package, available documents, and onboarding checklist independently of the heavier ATS comparison. It shows the ATS heading and a neutral loading message until the verified document assessment arrives. The separate ATS page retains its complete score calculation.

## Measurement
`e2e/local/performance-baseline.spec.ts` measures first visible heading and Navigation Timing TTFB on the disposable, synthetic local Supabase system. `LOCAL_PERF` output deliberately contains only route names and durations. It is **not** a real-user or production latency benchmark and makes no claims about live performance.

To claim numerical improvements, compare equivalent release commits on the same runner/hardware with the same synthetic fixture and then confirm p75 LCP/INP/CLS with privacy-safe production RUM or a controlled authenticated benchmark. Target UX: perceptible navigation feedback within 100 ms, no blocking spinner for independent sections, p75 LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1.

## Next optimization targets
- Admin client-directory query plan: role scan, profile lookup and verified-document counts. Replace exhaustive client scanning with indexed server-side paging/filtering only after a parity test against the existing directory results.
- Profile editor: controlled section-level data fetching and validation; avoid rerendering unrelated sections.
- PDF library/Template Studio: render previews on demand and keep heavy PDF libraries outside normal dashboard bundles.
- Route transitions and mobile performance: reduce hydration and interactive JavaScript; compare before/after browser traces.
- Performance regression guardrails: add representative datasets at multiple scales before enforcing latency budgets.

## Invariants
Never cache or share a user's private candidate data across requests; never bypass source confirmation, role permissions, regional readiness or version-protected document generation. No cached/placeholder ATS numbers may be passed off as measured results.

## Second engineering pass — data access, editing and mobile assurance
- **Admin directory:** `admin_directory_page_v1` is a private, service-role-only, admin-identity-checked SQL function that builds current source-review status, applies filtering and pagination in PostgreSQL and transfers at most 25 directory entries per page. The existing private PDF status verifier still checks the visible page; a missing migration fails closed. A 60-client synthetic fixture checks paging and search.
- **Career editor:** Memoized profile serialization prevents duplicate work on each keystroke, while deferred skill searching avoids blocking typing during suggestions. Career facts, revision checks and form submissions are unchanged.
- **Template Studio:** `get_template_studio_latest_activations` reads the newest version across the supported document families in one indexed, privately authorized call instead of one call per family. Existing draft immutability and activation version guards remain enforced.
- **Navigation:** Directory client-action links do not prefetch dozens of private client routes on initial render. Sidebar prefetch is restricted to the likely client documents destination.
- **PDF previews:** Verified PDF previews remain on-demand through the existing private endpoint. No PDF bytes or rendering library is loaded automatically on ordinary dashboard visits.
- **Mobile:** A disposable authenticated 390px-viewport test checks that key client pages do not overflow the root page horizontally. Route timings are logged but not treated as production user performance.

### Release discipline
Apply `20261208000600_admin_directory_page.sql` and `20261208000700_template_studio_latest_states.sql` after earlier migrations and before the application code that depends on them. Both functions fail closed for unauthorized clients. Recheck the production migration inventory and do not activate code before migration verification.

A green synthetic timing run does not establish live Core Web Vitals, a production p75 speed-up or concurrent load capacity. Real-client measurements and controlled before/after production-like benchmarks remain separate release acceptance work. A rollback may retain the additive private SQL functions and indexes.
