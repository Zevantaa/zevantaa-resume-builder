import { loadApprovedPackageCodes } from "@/features/document-generation/approved-package-service";
import { packageAllowsOutput } from "@/features/document-generation/package-routing";
import Link from "next/link";
import { notFound } from "next/navigation";

import { InlineAlert, SectionCard } from "@/components/ui";
import { AdminPdfRequest } from "@/features/document-generation/admin-pdf-request";
import { loadAdminCandidateProfile } from "@/features/document-generation/admin-global-ats-service";
import { calculateIndicativeAtsScore } from "@/features/document-generation/indicative-ats-score";
import { IndicativeAtsPanel } from "@/features/document-generation/indicative-ats-panel";
import { mapCandidateProfileToDocumentData } from "@/features/document-generation/profile-mapper";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminGlobalAtsPage({ params }: PageProps<"/admin/clients/[userId]/global-ats">) {
  const { userId } = await params;
  const profile = await loadAdminCandidateProfile(userId);
  if (!profile) notFound();
  const mapping = mapCandidateProfileToDocumentData(profile, "resume");
  const score = calculateIndicativeAtsScore(mapping);
  const approved = await loadApprovedPackageCodes(profile.selectedPackage);
  const entitled = packageAllowsOutput(profile.selectedPackage, "global-ats-resume", approved);

  return <div className="dashboard-page admin-v8-generator"><div className="layout-container-readable layout-stack admin-v8-generator-body">
    <header className="layout-stack">
      <p className="type-label text-text-muted">Admin QA · Global ATS Resume</p>
      <h1 className="type-heading-1">Global ATS Resume for {profile.fullName}</h1>
      <p className="type-body text-text-muted">
        This admin review path generates a single-column PDF from the saved structured profile. It does not parse the source upload,
        rewrite candidate facts or persist a generated document. The internal indicative score is calculated from the current saved profile.
      </p>
    </header>
    {entitled && <IndicativeAtsPanel result={score} />}
    <SectionCard title="Profile readiness" description="Only reviewed canonical data is eligible for PDF output.">
      {mapping.findings.length ? mapping.findings.map((finding, index) =>
        <InlineAlert key={`${finding.code}-${index}`} variant={finding.severity === "error" ? "error" : "warning"}>
          {finding.message}
        </InlineAlert>) : <p className="type-body">No required-data gaps were found.</p>}
      {entitled && mapping.canGenerate ? <AdminPdfRequest action={`/admin/clients/${encodeURIComponent(userId)}/global-ats/download`} label="Generate Global ATS PDF" /> : <p className="type-body text-text-muted">{entitled ? "Resolve the required data gaps before generating this resume." : "This package does not include the Global ATS resume."}</p>}
      {entitled && mapping.canGenerate ? <AdminPdfRequest action={`/admin/clients/${encodeURIComponent(userId)}/global-ats/privacy-masked/download`} label="Generate privacy-masked employer PDF" /> : null}
      {entitled && mapping.canGenerate ? <p className="type-supporting text-text-muted">Employer copy replaces direct candidate contact routes with a Zevantaa reference. It does not change the normal resume or saved profile.</p> : null}
    </SectionCard>
    <Link className="type-label admin-table-link" href={`/admin/clients/${encodeURIComponent(userId)}/edit`}>
      Return to client account
    </Link>
  </div></div>;
}
