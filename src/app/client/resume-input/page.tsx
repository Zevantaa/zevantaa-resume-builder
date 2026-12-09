import Link from "next/link";

import { InlineAlert, SectionCard } from "@/components/ui";
import { ClientCanonicalProfileConfirmation, ClientResumeProposalForm, SourceReviewPanel, RefreshResumeReview } from "@/features/client-portal/client-resume-input-forms";
import { getClientResumeInputReview } from "@/features/client-portal/client-resume-input-service";

export const dynamic = "force-dynamic";

export default async function ClientResumeInputPage() {
  const review = await getClientResumeInputReview();
  return <div className="dashboard-page"><div className="layout-container-readable layout-stack">
    <header className="layout-stack">
      <p className="type-label dashboard-kicker">Client portal: Resume input</p>
      <h1 className="type-heading-1">Review and confirm your extracted resume details</h1>
      <p className="type-body text-text-muted">Your extracted details are included by default. Edit or exclude anything that is incorrect, then confirm once to continue.</p>
    </header>
    {!review ? <InlineAlert variant="information">There is no current resume input request. Processing may still be running, or your profile is already ready.</InlineAlert> : <>
      <SectionCard title="Why input is needed" description="These findings contain no private resume text.">
        {review.findings.map((finding) => <InlineAlert key={finding.code} variant="warning">{finding.message}</InlineAlert>)}
      </SectionCard>
      <SourceReviewPanel sourceFileId={review.sourceFileId} coverage={review.coverage}/>
      <RefreshResumeReview key={review.jobId+review.reviewRevision} jobId={review.jobId} sourceFileId={review.sourceFileId} reviewRevision={review.reviewRevision} stale={review.staleExtraction}/>
      {review.proposals.length > 0 && <SectionCard title="Supported extracted details" description="Everything supported is included. Make changes only where needed.">
        <ClientResumeProposalForm key={review.reviewRevision} jobId={review.jobId} reviewRevision={review.reviewRevision} snapshot={{revision:review.profileRevision,sourceId:review.sourceFileId,photoId:review.photoId,packageCode:review.packageCode,regionalIntake:review.regionalIntake}} proposals={review.proposals} reviewOnlyEmployment={review.reviewOnlyEmployment} sourceFacts={review.sourceFacts} coverage={review.coverage} proposalStates={review.proposalStates} profile={review.profile} />
      </SectionCard>}
      <details className="smart-onboarding-edit-details" open={!review.proposals.length}><summary><strong>Use my saved career profile instead</strong><span>Optional</span></summary><SectionCard title="Use your saved structured profile" description="Use this when you entered or corrected the facts in the full career editor.">
        <p className="type-body">First update your career profile, then return here and confirm it. At least one verified employment, education, or project entry is required.</p>
        <Link className="type-button dashboard-primary-link" href="/client/career-profile">Update Career Profile</Link>
        {!review.staleExtraction&&<ClientCanonicalProfileConfirmation jobId={review.jobId} reviewRevision={review.reviewRevision} coverage={review.coverage} />}
      </SectionCard></details>
    </>}
    <Link className="type-button dashboard-text-link" href="/client">Return to overview</Link>
  </div></div>;
}
