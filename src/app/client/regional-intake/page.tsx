import Link from "next/link";

import { InlineAlert, PageHeader } from "@/components/ui";
import { ClientRegionalIntakeEditor } from "@/features/client-portal/client-regional-intake-editor";
import { getCurrentClientCareerProfile } from "@/features/client-portal/career-profile-service";
import { packageAllowsOutput } from "@/features/document-generation/package-routing";
import { loadApprovedPackageCodes } from "@/features/document-generation/approved-package-service";
import { getClientOnboarding } from "@/features/client-portal/onboarding-service";

export const dynamic = "force-dynamic";

export default async function ClientRegionalIntakePage() {
  const snapshot = await getCurrentClientCareerProfile();
  const approvals = await loadApprovedPackageCodes(snapshot?.profile.selectedPackage);
  const onboarding = approvals.length ? await getClientOnboarding() : null;
  return <div className="dashboard-page layout-container-readable layout-stack">
    <PageHeader eyebrow="Client portal" title="Regional targets and verified details"
      description="Confirm optional facts for your existing package outputs. Unknown facts may remain blank; no visa, qualification, or metric is inferred." />
    {snapshot ? <ClientRegionalIntakeEditor key={snapshot.revision} initial={snapshot.profile.regionalIntake}
      revision={snapshot.revision} education={snapshot.profile.education}
      globalEnabled={packageAllowsOutput(snapshot.profile.selectedPackage, "global-ats-resume", approvals)}
      employment={snapshot.profile.workExperience} sourceId={onboarding?.sourceId} photoId={onboarding?.photoId}
      asOfMonth={new Date().toISOString().slice(0, 7)} germanyEnabled={approvals.length > 0}
      gccEnabled={packageAllowsOutput(snapshot.profile.selectedPackage, "gcc-resume", approvals)}
      euEnabled={packageAllowsOutput(snapshot.profile.selectedPackage, "europass-eu-resume", approvals)} />
      : <InlineAlert variant="error">Your linked profile is unavailable. Contact Zevantaa support.</InlineAlert>}
    <Link className="type-button dashboard-text-link" href="/client/career-profile">Review career facts</Link>
  </div>;
}
