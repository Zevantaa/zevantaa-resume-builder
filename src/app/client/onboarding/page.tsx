import Link from "next/link";

import { confirmOnboardingAction } from "@/features/client-portal/confirm-onboarding-action";
import { deferRegionalGroupAction } from "@/features/client-portal/defer-regional-group-action";
import { getClientOnboarding } from "@/features/client-portal/onboarding-service";
import { getClientDashboardSummary } from "@/features/client-portal/contact-profile-service";
import { getClientIntakeFiles } from "@/features/client-portal/client-intake-service";
import { getClientResumeInputReview } from "@/features/client-portal/client-resume-input-service";
import { ClientResumeProposalForm, ClientCanonicalProfileConfirmation, SourceReviewPanel, RefreshResumeReview } from "@/features/client-portal/client-resume-input-forms";
import { getCurrentClientCareerProfile } from "@/features/client-portal/career-profile-service";
import { getCurrentClientSkillLibrary } from "@/features/client-portal/skill-library-service";
import { toCareerDraft } from "@/features/client-portal/career-profile-model";
import { ClientCareerEditor } from "@/features/client-portal/client-career-editor";
import { ClientRegionalIntakeEditor } from "@/features/client-portal/client-regional-intake-editor";
import { OnboardingResumeUpload } from "@/features/client-portal/onboarding-resume-upload";
import { OnboardingProcessingStatus } from "@/features/client-portal/onboarding-processing-status";
import { packageAllowsOutput } from "@/features/document-generation/package-routing";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const progress = [
  { label: "Upload resume", description: "We read your existing CV" },
  { label: "Review details", description: "Check your career information" },
  { label: "Final preferences", description: "Personalize your documents" },
] as const;

function activeStep(stage: string): number {
  if (stage === "upload" || stage === "processing") return 0;
  if (stage === "review") return 1;
  return 2;
}

export default async function OnboardingPage({ searchParams }: {
  searchParams: Promise<{ result?: string }>;
}) {
  const state = await getClientOnboarding();
  const [summary,files,review]=await Promise.all([
    getClientDashboardSummary(),
    state.stage==="upload"||state.stage==="confirm"?getClientIntakeFiles():Promise.resolve(null),
    state.stage==="review"?getClientResumeInputReview():Promise.resolve(null),
  ]);
  // Normal review already has the prepared profile. Load the full career editor
  // only for manual recovery; regional questions need canonical facts.
  const manualRecovery=state.stage==="review"&&!review?.proposals.length&&!review?.staleExtraction;
  const [career,skillLibrary]=await Promise.all([
    manualRecovery||state.stage==="regional"||state.stage==="deferred"?getCurrentClientCareerProfile():Promise.resolve(null),
    manualRecovery?getCurrentClientSkillLibrary():Promise.resolve([] as string[]),
  ]);
  const packageCode=state.packageCode;
  const approved=state.approvedPackageCodes;
  const active = activeStep(state.stage);
  const completed = state.stage === "complete";
  const params = await searchParams;
  const hasResume = Boolean(state.sourceId);
  const showPhoto = packageAllowsOutput(packageCode,"gcc-resume",approved) ||
    packageAllowsOutput(packageCode,"europass-eu-resume",approved) ||
    approved.length > 0;

  return <main className="dashboard-page layout-container-readable smart-onboarding">
    <header className="smart-onboarding-intro">
      <span className="smart-onboarding-eyebrow">ZEVANTAA CAREERS · GETTING STARTED</span>
      <h1 className="type-heading-1">{completed ? "You're all set!" : "Your professional profile starts here"}</h1>
      <p className="type-body">Hi{summary?.fullName ? `, ${summary.fullName.split(" ")[0]}` : ""}. {completed
        ? "Your information has been confirmed. Your documents will appear as soon as they are prepared."
        : "Three straightforward steps. We've already saved your package and contact information."}</p>
      {summary && <div className="smart-onboarding-package" aria-label="Your assigned package">
        <span>Your package</span><strong>{summary.packageName}</strong>
      </div>}
    </header>

    <ol className="smart-onboarding-progress" aria-label="Getting started progress">
      {progress.map((step,index) => <li key={step.label}
        className={completed || index < active ? "is-done" : index === active ? "is-current" : ""}
        aria-current={!completed && index === active ? "step" : undefined}>
        <span className="smart-onboarding-step-number">{completed || index < active ? "✓" : index + 1}</span>
        <span><strong>{step.label}</strong><small>{step.description}</small></span>
      </li>)}
    </ol>

    {params.result && <div className="smart-onboarding-warning" role="alert">
      Your information changed or needs another review. Nothing was lost. Check the highlighted step and continue.
    </div>}

    {completed ? <section className="smart-onboarding-panel smart-onboarding-finished">
      <span className="smart-onboarding-finished-symbol" aria-hidden="true">✓</span>
      <h2 className="type-heading-2">Your profile is confirmed</h2>
      <p>We are preparing the documents included in your package. Only verified documents will be available to download.</p>
      <Link className="auth-submit type-button smart-onboarding-primary" href="/client/documents">View my documents</Link>
      <Link className="type-button dashboard-text-link" href="/client">Go to my dashboard</Link>
    </section> : <section className="smart-onboarding-panel" aria-labelledby="smart-onboarding-current">
      <div className="smart-onboarding-panel-header">
        <span className="smart-onboarding-label">STEP {active + 1} OF 3</span>
        <h2 id="smart-onboarding-current" className="type-heading-2">{active === 0 ? "Upload your existing resume" :
          active === 1 ? "Let's check your career details" : "Just a few final preferences"}</h2>
        <p>{active === 0 ? "Upload your resume and we'll prepare the career details we can find. You won’t need to retype everything." :
          active === 1 ? "We have kept your existing information. Confirm only what is accurate, and correct anything that needs attention." :
          "These are the remaining questions for your assigned package. You can skip them for now and finish later."}</p>
      </div>

      {state.stage === "upload" && <OnboardingResumeUpload
        hasResume={hasResume} fileName={files?.resume?.originalFileName} showPhoto={showPhoto}/>}

      {state.stage === "processing" && <OnboardingProcessingStatus/>}

      {state.stage === "review" && <div className="smart-onboarding-content">
        <div className="smart-onboarding-success-note"><span aria-hidden="true">✓</span>
          Your resume has been uploaded. We have prepared the details we can recover; only change what needs correcting.</div>
        {career && !review?.proposals.length && <div className="smart-onboarding-review-grid">
          {([
            ["Work experience", career.profile.workExperience.length, "Positions and employers"],
            ["Education", career.profile.education.length, "Institutions and qualifications"],
            ["Skills", career.profile.skills.length, "Professional skills"],
            ["Languages", career.profile.languages.length, "Languages and proficiency"],
            ["Other information", career.profile.certifications.length +
              career.profile.projects.length + career.profile.additionalSections.length,
              "Certifications, projects and additional facts"],
          ] as const).map(([title,count,detail])=><div className="smart-onboarding-review-card" key={title}>
            <span className="smart-onboarding-review-check" aria-hidden="true">✓</span>
            <div><strong>{title}</strong><small>{detail}</small></div>
            <span className="smart-onboarding-review-count">{count} saved</span>
          </div>)}
        </div>}
        {review?.findings.some(f=>f.code!=="client-confirmation-required") ? <div className="smart-onboarding-warning" role="status">
          <strong>We need your help with a few details</strong>
          <ul>{review.findings.filter(f=>f.code!=="client-confirmation-required").map(f=><li key={f.code}>{f.message}</li>)}</ul>
        </div> : null}
        {review && (review.staleExtraction||!review.proposals.length ? <><SourceReviewPanel sourceFileId={review.sourceFileId} coverage={review.coverage}/><RefreshResumeReview key={review.jobId+review.reviewRevision} jobId={review.jobId} sourceFileId={review.sourceFileId} reviewRevision={review.reviewRevision} stale={review.staleExtraction}/></>:<details className="smart-onboarding-edit-details"><summary><strong>Original resume &amp; extraction options</strong><span>Optional</span></summary><SourceReviewPanel sourceFileId={review.sourceFileId} coverage={review.coverage}/><RefreshResumeReview key={review.jobId+review.reviewRevision} jobId={review.jobId} sourceFileId={review.sourceFileId} reviewRevision={review.reviewRevision} stale={review.staleExtraction}/></details>)}
        {review?.proposals.length ? <div className="smart-onboarding-task">
          <h3 className="type-heading-3">Review your prepared career details</h3>
          <ClientResumeProposalForm key={review.reviewRevision} jobId={review.jobId} reviewRevision={review.reviewRevision} snapshot={{revision:review.profileRevision,sourceId:review.sourceFileId,photoId:review.photoId,packageCode:review.packageCode,regionalIntake:review.regionalIntake}} proposals={review.proposals} reviewOnlyEmployment={review.reviewOnlyEmployment} sourceFacts={review.sourceFacts} coverage={review.coverage}
            proposalStates={review.proposalStates} profile={review.profile}/>
        </div> : null}
        {state.stage==="review"&&review?.proposals.length&&!career ? <details className="smart-onboarding-edit-details"><summary><strong>Need to add information?</strong><span>Optional</span></summary><Link href="/client/career-profile" className="type-button dashboard-text-link">Open full career editor</Link></details>:null}
        {career && <details className="smart-onboarding-edit-details">
          <summary><strong>Need to correct or add information?</strong><span>Open career editor</span></summary>
          <div className="smart-onboarding-editor-container">
            <ClientCareerEditor key={career.revision} initial={toCareerDraft(career.profile)}
              revision={career.revision} skillLibrary={skillLibrary}/>
          </div>
        </details>}
        {review && !review.staleExtraction && (review.proposals.length ? <details className="smart-onboarding-edit-details"><summary><strong>Use my existing saved profile instead</strong><span>Optional</span></summary><p>Choose this only if your saved profile already contains all relevant information.</p><ClientCanonicalProfileConfirmation jobId={review.jobId} reviewRevision={review.reviewRevision} coverage={review.coverage}/></details>:<div className="smart-onboarding-task"><h3 className="type-heading-3">Confirm your saved career details</h3><p>If you have added the missing information, confirm your profile to continue.</p><ClientCanonicalProfileConfirmation jobId={review.jobId} reviewRevision={review.reviewRevision} coverage={review.coverage}/></div>)}
        {!review && <div className="smart-onboarding-warning">
          Your source needs a final check before you can continue. If processing has stopped, contact Zevantaa support.
        </div>}
      </div>}

      {(state.stage === "regional" || state.stage === "deferred") && <div className="smart-onboarding-content">
        <div className="smart-onboarding-remaining">
          <strong>{state.stage === "deferred" ? "You can continue to your dashboard" : "A few details are still missing"}</strong>
          <p>Answer now, skip individual groups, or choose Skip regional details for now.
            Nothing is filled in automatically. Documents requiring missing facts will remain pending until you complete them.</p>
          {state.regionalDeferral.skipAll && <p role="status">Regional questions skipped for now. You can return any time.</p>}
          {state.regionalGroups.map(group => <div className="regional-subcard" key={group.id}>
            <strong>{group.label}</strong>
            <ul>{group.missing.map(item => <li key={item}>{item}</li>)}</ul>
            <form action={deferRegionalGroupAction}>
              <input type="hidden" name="revision" value={state.revision}/>
              <input type="hidden" name="sourceId" value={state.sourceId ?? ""}/>
              <input type="hidden" name="packageCode" value={state.packageCode}/>
              <input type="hidden" name="group" value={group.id}/>
              <input type="hidden" name="defer" value={state.regionalDeferral.skippedGroups.includes(group.id) ? "no" : "yes"}/>
              <button className="type-button" type="submit">
                {state.regionalDeferral.skippedGroups.includes(group.id) ? "Mark for completion" : "Skip this group for now"}
              </button>
            </form>
          </div>)}
          <form action={deferRegionalGroupAction}>
            <input type="hidden" name="revision" value={state.revision}/>
            <input type="hidden" name="sourceId" value={state.sourceId ?? ""}/>
            <input type="hidden" name="packageCode" value={state.packageCode}/>
            <input type="hidden" name="group" value="all"/>
            <input type="hidden" name="defer" value={state.regionalDeferral.skipAll ? "no" : "yes"}/>
            <button type="submit" className="type-button dashboard-primary-link">
              {state.regionalDeferral.skipAll ? "Resume regional questions" : "Skip regional details for now"}
            </button>
          </form>
          {state.stage === "deferred" && <Link href="/client" className="type-button dashboard-text-link">
            Open my dashboard
          </Link>}
        </div>
        {career && <ClientRegionalIntakeEditor onboardingMode packageCode={packageCode} key={career.revision}
          initial={career.profile.regionalIntake} revision={career.revision}
          education={career.profile.education} employment={career.profile.workExperience}
          sourceId={state.sourceId} photoId={state.photoId}
          globalEnabled={packageAllowsOutput(packageCode,"global-ats-resume",approved)}
          gccEnabled={packageAllowsOutput(packageCode,"gcc-resume",approved)}
          euEnabled={packageAllowsOutput(packageCode,"europass-eu-resume",approved)}
          germanyEnabled={approved.length > 0}
          asOfMonth={new Date().toISOString().slice(0,7)}/>}
        <p className="smart-onboarding-assurance">Save any confirmed answers when ready. Skipped groups are not assumed accurate; your progress is preserved and you can return here later.</p>
        <details className="smart-onboarding-edit-details">
          <summary><strong>Need to update your career facts?</strong><span>Edit profile</span></summary>
          <Link href="/client/career-profile" className="type-button dashboard-text-link">Open full career editor</Link>
        </details>
      </div>}

      {state.stage === "confirm" && <div className="smart-onboarding-content">
        <div className="smart-onboarding-success-note"><span aria-hidden="true">✓</span>
          Your career details and package preferences are ready.</div>
        <div className="smart-onboarding-final-summary">
          <div><span>Assigned package</span><strong>{summary?.packageName ?? packageCode}</strong></div>
          <div><span>Resume</span><strong>{files?.resume?.originalFileName ?? "Saved securely"}</strong></div>
          <div><span>Career details</span><strong>Reviewed</strong></div>
          <div><span>Regional details</span><strong>Completed</strong></div>
        </div>
        <form action={confirmOnboardingAction} className="smart-onboarding-confirm-form">
          <input type="hidden" name="revision" value={state.revision}/>
          <input type="hidden" name="sourceId" value={state.sourceId ?? ""}/>
          <input type="hidden" name="photoId" value={state.photoId ?? ""}/>
          <input type="hidden" name="packageCode" value={state.packageCode}/>
          <label className="smart-onboarding-confirm-checkbox">
            <input type="checkbox" name="confirm" value="yes" required/>
            <span>I’ve checked my career information and regional details and confirm they are accurate. I authorize Zevantaa to prepare the documents in my package.</span>
          </label>
          <button type="submit" className="auth-submit type-button smart-onboarding-primary">Finish & prepare my documents</button>
        </form>
        <details className="smart-onboarding-edit-details">
          <summary><strong>Want to double-check anything?</strong><span>Review saved information</span></summary>
          <div className="smart-onboarding-review-links">
            <Link href="/client/career-profile">Review career details</Link>
            <Link href="/client/regional-intake">Review regional preferences</Link>
          </div>
        </details>
      </div>}
    </section>}
    {!completed && <footer className="smart-onboarding-help">
      <span>Need assistance? Zevantaa can help you complete your profile.</span>
      <Link href="/client">Go to your dashboard</Link>
      <Link href="/client/help?topic=onboarding">Get step-by-step help</Link>
    </footer>}
  </main>;
}
