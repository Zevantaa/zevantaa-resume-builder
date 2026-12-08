import Link from "next/link";
import { after } from "next/server";
import { InlineAlert, PageHeader, StatusBadge } from "@/components/ui";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { processDocumentRegenerationJobs } from "@/features/document-generation/document-regeneration-service";
import { getClientDashboardEvidence } from "./client-dashboard-service";
import { buildClientDashboardView } from "./client-dashboard-view";
import { getClientDashboardSummary, resolveLinkedClientProfile } from "./contact-profile-service";
import { getCurrentClientDocumentHistory } from "./client-document-history-service";

export type DocumentTab = "resumes" | "letters" | "history";
function letterOutput(id: string) { return id.endsWith("cover-letter") || id === "germany-anschreiben"; }
const tabs: {id:DocumentTab;label:string}[] = [
  {id:"resumes",label:"Resumes"}, {id:"letters",label:"Cover Letters"}, {id:"history",label:"History"},
];

export async function ClientDocumentWorkspace({
  coverLettersOnly = false, selectedTab = "resumes",
}: { coverLettersOnly?: boolean; selectedTab?: DocumentTab }) {
  const tab = coverLettersOnly ? "letters" : selectedTab;
  const actor = await requireApplicationRole("client");
  const linked = await resolveLinkedClientProfile();
  if (linked && actor.userId) after(async () => {
    try { await processDocumentRegenerationJobs(linked.profileId, actor.userId!, 1); }
    catch { /* Durable jobs remain queued for a later authorized worker. */ }
  });
  const [summary,evidence,history] = await Promise.all([
    getClientDashboardSummary(),
    getClientDashboardEvidence(),
    tab==="history" ? getCurrentClientDocumentHistory() : Promise.resolve([]),
  ]);
  const view = buildClientDashboardView(summary, evidence, null);
  const outputs = view.outputs.filter(item=>letterOutput(item.id)===(tab==="letters"));
  const allReady = view.outputs.filter(item=>item.documentId).length;
  return <div className="dashboard-page dashboard-workspace-page client-v8-documents client-outcome-page layout-stack">
    <PageHeader title="My Documents" eyebrow="Your career workspace"
      description="Your package resumes, cover letters and document history. Download links appear only when a private PDF is verified."/>
    {summary && evidence && <section className="client-doc-summary">
      <div><span>Your package</span><strong>{summary.packageName}</strong></div>
      <div><span>Available now</span><strong>{allReady} of {view.outputs.length} documents</strong></div>
    </section>}
    <nav className="client-doc-tabs" aria-label="Document categories">
      {tabs.map(item=><Link key={item.id}
        href={item.id==="resumes"?"/client/documents":`/client/documents?tab=${item.id}`}
        aria-current={tab===item.id?"page":undefined}>
        {item.label}
      </Link>)}
    </nav>
    {!summary || !evidence ? <InlineAlert variant="error">Your linked profile is unavailable. Contact Zevantaa support.</InlineAlert>
      : !view.routing ? <InlineAlert variant="warning">Your assigned package cannot be verified. Contact Zevantaa support.</InlineAlert>
      : tab==="history" ? <section className="dashboard-workspace-panel layout-stack" aria-label="Previous versions">
        <h2 className="type-heading-3">Previous document versions</h2>
        <p className="type-supporting">Historical documents are preserved for audit. Previous or outdated versions cannot be downloaded through the current-document link.</p>
        {history.length ? <div className="client-v8-doc-library">
          {history.map(item=><article className="client-v8-doc-card" key={item.id}>
            <div className="client-v8-doc-card-top"><span className="client-v8-doc-icon" aria-hidden="true">PDF</span>
              <StatusBadge variant="neutral">{item.status==="outdated"?"Outdated":"Previous version"}</StatusBadge></div>
            <h3 className="type-heading-3">{item.title}</h3>
            <p className="type-supporting">Version {item.version}{item.generatedAt?` · ${new Date(item.generatedAt).toLocaleDateString("en-IN")}`:""}</p>
            <p className="type-supporting">For the latest verified document, open the appropriate Resumes or Cover Letters tab.</p>
          </article>)}
        </div>:<p className="client-doc-empty">No previous versions are recorded for your current package.</p>}
      </section>
      : <section className="dashboard-workspace-panel layout-stack" aria-label={tab==="letters"?"Cover-letter availability":"Resume availability"}>
        <header className="client-doc-section-heading">
          <h2 className="type-heading-3">{tab==="letters"?"Your Cover Letters":"Your Resumes"}</h2>
          <p className="type-supporting">{tab==="letters"
            ?"Letters included in your assigned package, with real preparation status."
            :"Resume formats included in your assigned package, with real preparation status."}</p>
        </header>
        <div className="client-v8-doc-library">
          {outputs.map(item=><article className="client-v8-doc-card" key={item.id}>
            <div className="client-v8-doc-card-top"><span aria-hidden="true" className="client-v8-doc-icon">PDF</span>
              <StatusBadge variant={item.documentId?"success":evidence.documentUpdates[item.id]==="failed"?"error":"neutral"}>
                {item.documentId?"Ready":evidence.documentUpdates[item.id]==="failed"?"Needs attention":
                evidence.documentUpdates[item.id]==="updating"?"Preparing":item.state}
              </StatusBadge></div>
            <h3 className="type-heading-3">{item.label}</h3>
            <p className="type-supporting">{item.documentId?
              `Verified private PDF · Version ${evidence.documentDetails[item.id]?.version??1}${evidence.documentDetails[item.id]?.generatedAt?` · ${new Date(evidence.documentDetails[item.id]!.generatedAt).toLocaleDateString("en-IN")}`:""}`
              :evidence.documentUpdates[item.id]==="failed"?"Zevantaa needs to retry this document.":
              evidence.documentUpdates[item.id]==="updating"?"Your updated document is being prepared.":
              "No verified downloadable PDF yet."}</p>
            {item.documentId?<div className="client-doc-actions"><Link className="type-button dashboard-text-link" target="_blank" rel="noopener noreferrer" href={`/client/documents/${item.documentId}/download?preview=1`}>Preview PDF</Link><Link className="type-button dashboard-primary-link" href={`/client/documents/${item.documentId}/download`}>Download PDF</Link></div>
              :<span className="type-supporting">The download button appears once the file is verified.</span>}
          </article>)}
        </div>
        {!outputs.length && <p className="client-doc-empty">Your package does not include {tab==="letters"?"cover letters":"resumes"} in this category.</p>}
        {outputs.length>0 && outputs.every(item=>!item.documentId) &&
          <InlineAlert variant="information">Your entitled documents will be prepared as soon as your verified profile is ready.</InlineAlert>}
      </section>}
    <aside className="client-outcome-next-link">
      <span>Want to understand how the generated resumes compare with your original?</span>
      <Link href="/client/ats">View ATS Performance</Link>
    </aside>
  </div>;
}
