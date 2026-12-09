import Link from "next/link";
import { Suspense } from "react";
import { ClientDashboardAtsPanel } from "./client-dashboard-ats-panel";
import { InlineAlert, PageHeader, StatusBadge } from "@/components/ui";
import { getClientDashboardEvidence } from "./client-dashboard-service";
import { buildClientDashboardView } from "./client-dashboard-view";
import { getClientDashboardSummary } from "./contact-profile-service";
import { getClientOnboarding } from "./onboarding-service";

function isLetter(id:string) { return id.endsWith("cover-letter")||id==="germany-anschreiben"; }

export async function ClientDashboardPage() {
  const [summary,evidence,onboarding] = await Promise.all([
    getClientDashboardSummary(),getClientDashboardEvidence(),getClientOnboarding(),
  ]);
  const view=buildClientDashboardView(summary,evidence,null);
  const expected=view.outputs.length;
  const ready=view.outputs.filter(item=>Boolean(item.documentId)).length;
  const resumeCount=view.outputs.filter(item=>!isLetter(item.id)).length;
  const letterCount=expected-resumeCount;
  const requiresAttention=view.outputs.some(item=>item.state==="Update failed");
  const remaining=onboarding.regionalGroups;
  const incomplete=remaining.length > 0;
  const deferred=onboarding.stage === "deferred";
  const nextAction=!view.resumeAvailable?
    {href:"/client/profile",label:"Upload your resume",message:"Add your existing resume to start preparing your documents."}:
    !view.reviewConfirmed && !deferred?
    {href:"/client/onboarding",label:"Complete your profile",message:"Check the information in your resume and finish your preferences."}:
    deferred?
    {href:"/client/onboarding",label:"Complete skipped details",message:"Your documents can be prepared now. Add country preferences for better job targeting."}:
    requiresAttention?
    {href:"/client/documents",label:"Review document status",message:"A document needs attention from Zevantaa."}:
    ready<expected?
    {href:"/client/documents",label:"Track my documents",message:"Your verified profile is ready. Your remaining documents are being prepared."}:
    {href:"/client/documents",label:"View my documents",message:"Your verified documents are available to download."};

  return <div className="dashboard-page client-outcome-page layout-stack">
    <PageHeader eyebrow="Your career workspace"
      title={summary?`Welcome, ${summary.fullName.split(" ")[0]}`:"My Career Workspace"}
      description=""/>
    {!summary||!evidence?<InlineAlert variant="error">Your linked profile is unavailable. Contact Zevantaa support.</InlineAlert>:
    <>
      <section className="client-outcome-hero" aria-labelledby="outcome-package-heading">
        <div>
          <span className="client-outcome-kicker">YOUR PACKAGE</span>
          <h2 className="type-heading-2" id="outcome-package-heading">{summary.packageName}</h2>
          <p>{view.reviewConfirmed?"Your latest uploaded resume has been reviewed.":"Your career profile needs confirmation before documents are prepared."}</p>
        </div>
        <StatusBadge variant={view.reviewConfirmed?"success":"neutral"}>
          {view.reviewConfirmed?"Career details reviewed":"Profile setup"}
        </StatusBadge>
      </section>

      <section className="client-outcome-next" aria-labelledby="outcome-next-heading">
        <div>
          <span className="client-outcome-kicker">YOUR NEXT STEP</span>
          <h2 className="type-heading-3" id="outcome-next-heading">{nextAction.label}</h2>
          <p>{nextAction.message}</p>
        </div>
        <Link className="type-button dashboard-primary-link" href={nextAction.href}>{nextAction.label}</Link>
      </section>

      {incomplete && <section className="dashboard-workspace-panel layout-stack"
        aria-labelledby="outcome-regional-reminders">
        <div className="client-outcome-section-title">
          <div>
            <span className="client-outcome-kicker">YOUR PROFILE CHECKLIST</span>
            <h2 className="type-heading-3" id="outcome-regional-reminders">
              {deferred ? "Skipped for now — complete for better results" : "Information still needed"}
            </h2>
            <p>Missing details may reduce how closely your documents match your preferred country or job. We can still prepare eligible resumes with the information you provided. Some country-specific documents may need more information.</p>
          </div>
          <Link href="/client/onboarding" className="type-button dashboard-text-link">
            Complete missing details
          </Link>
        </div>
        <div className="client-outcome-document-list">
          {remaining.map(group=><article key={group.id}>
            <div className="client-outcome-doc-icon" aria-hidden="true">!</div>
            <div><strong>{group.label}</strong>
              <small>{group.missing.join(" ")}</small>
            </div>
            <StatusBadge variant="neutral">
              {onboarding.regionalDeferral.skipAll ||
                onboarding.regionalDeferral.skippedGroups.includes(group.id) ? "Skipped for now" : "Needs attention"}
            </StatusBadge>
          </article>)}
        </div>
        <p className="type-supporting">You can add these details at any time.</p>
      </section>}

      {onboarding.performanceTips.length > 0 && <section className="dashboard-workspace-panel layout-stack"
        aria-labelledby="outcome-performance-checklist">
        <div className="client-outcome-section-title">
          <div>
            <span className="client-outcome-kicker">OPTIONAL RESUME OPTIMIZATION</span>
            <h2 className="type-heading-3" id="outcome-performance-checklist">Improve your job targeting</h2>
            <p>These suggestions are optional; they do not block basic onboarding or guarantee an ATS outcome.</p>
          </div>
          <Link href="/client/regional-intake" className="type-button dashboard-text-link">Update preferences</Link>
        </div>
        <ul>{onboarding.performanceTips.map(tip=><li key={tip.title}>
          <strong>{tip.title}</strong> — {tip.explanation}
        </li>)}</ul>
      </section>}
      <section className="client-outcome-metrics" aria-label="Your current document status">
        <div><span>Documents ready</span><strong>{ready} / {expected}</strong><small>Your assigned package</small></div>
        <div><span>Resumes included</span><strong>{resumeCount}</strong><small></small></div>
        <div><span>Cover letters included</span><strong>{letterCount}</strong><small></small></div>
      </section>

      <section className="dashboard-workspace-panel layout-stack" aria-labelledby="outcome-documents-heading">
        <div className="client-outcome-section-title">
          <div><span className="client-outcome-kicker"></span>
            <h2 className="type-heading-3" id="outcome-documents-heading">My Resumes & Cover Letters</h2>
            <p>Download your ready documents or check preparation status.</p>
          </div>
          <Link className="type-button dashboard-text-link" href="/client/documents">View all documents</Link>
        </div>
        {!view.routing?<InlineAlert variant="warning">Your assigned package could not be verified. Please contact Zevantaa support.</InlineAlert>:
          <div className="client-outcome-document-list">
            {view.outputs.slice(0,6).map(item=><article key={item.id}>
              <div className="client-outcome-doc-icon" aria-hidden="true">PDF</div>
              <div><strong>{item.label}</strong><small>{isLetter(item.id)?"Cover letter":"Resume"} · {item.documentId?"Ready to download":item.state}</small></div>
              {item.documentId?<Link className="type-button dashboard-text-link" href={`/client/documents/${item.documentId}/download`}>Download PDF</Link>
                :<StatusBadge variant={item.state==="Update failed"?"error":"neutral"}>{item.state}</StatusBadge>}
            </article>)}
            {!view.outputs.length&&<p>No documents are included in your package.</p>}
          </div>}
        {view.outputs.length>6&&<p className="type-supporting">{view.outputs.length-6} more documents in My Documents.</p>}
      </section>

      <Suspense fallback={<section className="dashboard-workspace-panel layout-stack" aria-label="Loading ATS performance" aria-busy="true">
        <h2 className="type-heading-3">ATS Performance</h2>
        <p className="type-supporting" role="status">Loading verified document comparisons…</p>
      </section>}>
        <ClientDashboardAtsPanel/>
      </Suspense>

      <section className="dashboard-workspace-panel client-outcome-profile-link"
        aria-labelledby="client-help-desk-heading">
        <div>
          <span className="client-outcome-kicker">GUIDED ASSISTANCE</span>
          <h2 className="type-heading-3" id="client-help-desk-heading">Help Desk</h2>
          <p className="type-supporting">Need help with your resume or account?</p>
        </div>
        <Link href="/client/help" className="type-button dashboard-text-link">Explore Help Desk</Link>
      </section>

      <section className="dashboard-workspace-panel client-outcome-profile-link">
        <div><h2 className="type-heading-3">My Career Profile</h2>
          <p className="type-supporting">Check work experience, education, skills, preferences and uploaded files in one place.</p>
        </div>
        <Link href="/client/career-profile" className="type-button dashboard-text-link">View career profile</Link>
      </section>
    </>}
  </div>;
}
