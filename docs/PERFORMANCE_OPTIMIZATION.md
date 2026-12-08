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
