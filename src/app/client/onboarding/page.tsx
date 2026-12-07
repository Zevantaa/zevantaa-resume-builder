import Link from "next/link";
import { getClientOnboarding } from "@/features/client-portal/onboarding-service";
import { confirmOnboardingAction } from "@/features/client-portal/confirm-onboarding-action";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const state = await getClientOnboarding();
  const result = (await searchParams).result;
  const steps = ["upload", "processing", "review", "regional", "confirm", "complete"] as const;
  return <main className="dashboard-page layout-stack layout-container-readable">
    <header><p className="type-label dashboard-kicker">Your private onboarding</p><h1 className="type-heading-1">Build your verified career profile</h1>
      <p>Review your facts and regional details before authorizing generation. Your saved document history is preserved.</p></header>
    <ol className="onboarding-steps" aria-label="Onboarding progress">{steps.map((step, index) => <li key={step} aria-current={state.stage === step ? "step" : undefined}>
      <span>{index + 1}</span> {step}</li>)}</ol>
    {result && <p role="alert">Your profile changed or a required review is incomplete. Review the current details and confirm again.</p>}
    <section className="dashboard-workspace-panel layout-stack" aria-labelledby="next-step">
      <h2 id="next-step" className="type-heading-3">Current step: {state.stage}</h2>
      {state.stage === "upload" && <Link href="/client/profile">Upload your PDF, DOC or DOCX resume</Link>}
      {state.stage === "processing" && <><p>Your resume is queued or being extracted. No facts are confirmed automatically.</p><Link href="/client/onboarding">Refresh processing status</Link></>}
      {state.stage === "review" && <><Link href="/client/resume-input">Review extraction and confirm supported facts</Link><Link href="/client/career-profile">Edit your structured career profile</Link><Link href="/client/profile">Replace a file or retry with a corrected resume</Link></>}
      {state.stage === "regional" && <><ul>{state.regionalMissing.map(item => <li key={item}>{item}</li>)}</ul><Link href="/client/regional-intake">Complete package-specific regional questions</Link><Link href="/client/career-profile">Review languages and career facts</Link></>}
      {state.stage === "confirm" && <form action={confirmOnboardingAction} className="layout-stack">
        <Link href="/client/career-profile">Review every saved career section</Link>
        <Link href="/client/regional-intake">Review your regional answers and photo consent</Link>
        <input type="hidden" name="revision" value={state.revision} />
        <input type="hidden" name="sourceId" value={state.sourceId ?? ""} />
        <input type="hidden" name="photoId" value={state.photoId ?? ""} />
        <input type="hidden" name="packageCode" value={state.packageCode} />
        <label><input name="confirm" value="yes" type="checkbox" required /> I reviewed my latest career facts and regional details and authorize generation of my package documents.</label>
        <button className="dashboard-primary-link" type="submit">Confirm and generate my documents</button>
      </form>}
      {state.stage === "complete" && <Link href="/client">Open your workspace</Link>}
    </section>
  </main>;
}
