# Zevantaa ATS — Rule-Based Help Desk & Knowledge Desk

## What this delivers
- **Client Help Desk** at \`/client/help\`: category browsing, ranked deterministic word/keyword search, contextual links from the dashboard and onboarding, plain-text approved answers, helpful/unhelpful votes, and private support requests with reply history.
- **Admin Help Desk** at \`/admin/help\`: browse administrator/both-audience published internal procedures.
- **Admin Knowledge Desk** at \`/admin/knowledge\`: create, edit, save as draft, explicitly publish, archive, assign categories/audiences, maintain synonym keywords, inspect feedback, and see immutable prior revisions.
- **Admin support queue** at \`/admin/support\`: read client requests, reply, and classify as open, in progress or resolved.
- **Onboarding access**: clients may open help even before completing the source resume and regional intake. Unverified regional facts never get confirmed by opening help.

## Non-AI architecture
The system uses strict article categories and a deterministic relevance score over existing approved titles, summaries, bodies and manually entered keywords. It does not invoke a model, semantic embedding API, third-party chatbot or automatic text generation. Unknown answers are never fabricated. Clients can create a support request; administrators can turn recurring requests and negative feedback into new human-reviewed knowledge.

Seed content is deliberately limited to behaviour established in the application: uploads, review, regional skips, document readiness, indicative ATS scores, private downloads and account help. In particular, no immigration eligibility or visa guarantee is asserted.

## Security and governance
- All four tables have RLS enabled and **no anon/authenticated grants**. Access is through authenticated server-only services with administrator or linked-client authorization.
- Published articles are independently filtered by audience. Drafts and archived articles are never returned in client search results.
- Client feedback and tickets bind to a server-resolved linked profile. A client cannot select another profile in a request.
- Admin updates are compare-and-swap revision checked. Every update writes an immutable previous-version snapshot. Published articles require an explicit publish action.
- Text lengths, categories, audiences and keywords are bounded. Answers are rendered as React text (not executable HTML); no remote assets are embedded from knowledge entries.
- Requests tell clients not to submit passwords or sensitive documents. No file attachments are accepted by the Help Desk.
- The Help Desk does not change ATS scores, candidate packages, resume facts, onboarding confirmation or document authorization.

## Release checklist
1. Reconcile all local migration hashes with the production history. Do not replay preexisting manually applied migrations.
2. Restore-check database and private Storage backups in a separate environment before schema changes.
3. Apply migrations in exact order. This increment introduces \`20261208000400_help_desk_knowledge.sql\`; earlier draft Studio and regional-deferral migrations also remain relevant.
4. Complete quality/security, isolated PostgreSQL and local authenticated browser tests.
5. Release the matching Next.js SHA with the schema, then smoke test client help search, account roles, feedback, a client ticket and admin response using **synthetic** accounts.
6. Keep a rollback route to prior application. The additive Help Desk data may be left in place; do not delete historical articles or client support messages when rolling back code.

## Operating responsibilities
- **Zevantaa administrator:** review article accuracy, publish draft knowledge, periodically check negative votes and unresolved support requests.
- **Clients:** browse verified guidance, leave feedback and submit a support request if necessary.
- **Release operator:** apply reviewed schema/code changes together and verify access isolation.
- No support response time or delivery SLA is claimed or automated.
