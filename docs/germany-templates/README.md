# Germany (DACH) starter masters — DRAFT
Source: Zevantaa client specification v4 (ZEV-FUNC-SPEC-2026-07), November 14–15 emails. This directory contains **starter HTML source templates** for a two-document Germany package (Lebenslauf and one-page Anschreiben).

- A4 with 16–17 mm margins; German resume 26% date and 74% details, 35 × 45 mm photo slot, source-confirmed gap notes (>2 months), city/date and optional signature.
- German cover letter: recipient address block about 45 mm from page top, right-aligned location/date, subject without RE: or Betreff:, formal salutation, 18 mm optional signature space.
- Tokens `{{field}}` are an INTERFACE CONTRACT, **not** safe to evaluate by interpolation of arbitrary user HTML. Escape user values, render repeatable timeline entries from typed data, omit missing optional fields and validate one-page overflow.
- A photo, DOB, nationality, visa/work authorization, EQF, CEFR or gap reason must not be invented; require client confirmation and applicable consent. Product-specific requirements must not be misrepresented as legal mandates.
- **No production integration yet.** Current output pipeline uses `@react-pdf/renderer`, not HTML runtime templates. Implement validated design-DSL adapter in Template Management Studio before activation. Keep Germany outputs disabled until package entitlement and client sign-off.
- Do not override actual ATS scores to create artificial 93/100 pass results. Quality gate targets >=93 AND >=original assessment; if not reached, mark revision required, preserve score and improvement findings.
