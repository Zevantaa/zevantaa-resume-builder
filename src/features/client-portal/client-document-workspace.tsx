import Link from "next/link";
import { after } from "next/server";

import { InlineAlert, PageHeader, StatusBadge } from "@/components/ui";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { processDocumentRegenerationJobs } from "@/features/document-generation/document-regeneration-service";
import { DocumentAtsComparisonCard } from "@/features/document-generation/document-ats-comparison-card";
import { getCurrentClientDocumentAtsComparison } from "@/features/document-generation/document-ats-comparison-service";

import { getCurrentClientAtsScore } from "./client-ats-score-service";
import { getClientDashboardEvidence } from "./client-dashboard-service";
import { buildClientDashboardView } from "./client-dashboard-view";
import { getClientDashboardSummary, resolveLinkedClientProfile } from "./contact-profile-service";

export async function ClientDocumentWorkspace({ coverLettersOnly = false }: { coverLettersOnly?: boolean }) {
  const actor = await requireApplicationRole("client");
  const linked = await resolveLinkedClientProfile();
  if (linked && actor.userId) after(async () => {
    try { await processDocumentRegenerationJobs(linked.profileId, actor.userId!, 1); }
    catch { /* Queue remains durable for the next authorized visit. */ }
  });
  const [summary, evidence, score, comparison] = await Promise.all([
    getClientDashboardSummary(), getClientDashboardEvidence(), getCurrentClientAtsScore(),
    getCurrentClientDocumentAtsComparison(),
  ]);
  const view = buildClientDashboardView(summary, evidence, score);
  const outputs = view.outputs.filter((item) => (item.id.endsWith("cover-letter") || item.id === "germany-anschreiben") === coverLettersOnly);
  return <div className="dashboard-page dashboard-workspace-page client-v8-documents">
    <PageHeader
      description="Only outputs in your assigned package appear here. A download is shown only for a verified saved PDF."
      eyebrow="Client portal · Output workspace"
      title={coverLettersOnly ? "Cover letters" : "Resumes & documents"}
    />
    {!coverLettersOnly && <DocumentAtsComparisonCard comparison={comparison} />}
    {!summary || !evidence ? <InlineAlert variant="error">Your linked profile is unavailable. Please contact Zevantaa support.</InlineAlert> :
      <section className="dashboard-workspace-panel" aria-label={coverLettersOnly ? "Cover-letter availability" : "Resume availability"}>
        {!view.routing ? <InlineAlert variant="warning">Assigned package unavailable. Contact Zevantaa support.</InlineAlert> :
          <div className="client-v8-doc-library">
            {outputs.map((item) => <article className="client-v8-doc-card" key={item.id}>
              <div className="client-v8-doc-card-top"><span aria-hidden="true" className="client-v8-doc-icon">{item.label.slice(0, 2).toUpperCase()}</span>
                <StatusBadge variant={item.documentId ? "success" : evidence.documentUpdates[item.id] === "failed" ? "error" : "neutral"}>
                  {item.documentId ? "Current" : evidence.documentUpdates[item.id] === "failed" ? "Update failed" : evidence.documentUpdates[item.id] === "updating" ? "Updating" : item.state}
                </StatusBadge></div>
              <h2 className="type-heading-3">{item.label}</h2>
              <p className="type-supporting text-text-muted">{item.documentId
                ? `Verified private PDF · v${evidence.documentDetails[item.id]?.version ?? 1} · generated ${evidence.documentDetails[item.id]?.generatedAt ? new Date(evidence.documentDetails[item.id]!.generatedAt).toLocaleDateString("en-IN") : "recently"}`
                : evidence.documentUpdates[item.id] === "failed" ? "A document update failed; Zevantaa can retry it."
                  : evidence.documentUpdates[item.id] === "updating" ? "Your updated document is being prepared."
                    : "No verified stored PDF yet"}</p>
              {item.documentId ? <Link className="type-button dashboard-primary-link" href={`/client/documents/${item.documentId}/download`}>Download PDF</Link>
                : <span className="type-supporting text-text-muted">This entitled output will be prepared automatically.</span>}
            </article>)}
            {!outputs.length && <p className="type-supporting text-text-muted">This package does not include {coverLettersOnly ? "cover letters" : "resume outputs"}. Contact Zevantaa if you need a different package.</p>}
            {outputs.length > 0 && outputs.every((item) => !item.documentId) &&
              <InlineAlert variant="information">No stored PDFs are available yet. Every eligible document is queued automatically once the profile is ready.</InlineAlert>}
          </div>}
      </section>}
    <Link className="type-button dashboard-text-link" href="/client">Return to overview</Link>
  </div>;
}
