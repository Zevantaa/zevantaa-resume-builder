import { requireApplicationRole } from "@/features/authentication/authorization";
import { V1_TEMPLATE_IMPLEMENTATION_VERSION, TEMPLATE_REFERENCE_STATUS } from "@/features/document-generation/template-version";
import { OUTPUT_TITLES } from "@/features/client-portal/client-dashboard-view";
import { TemplateStudioDraftForm } from "@/features/document-generation/template-studio-draft-form";
import { StudioActivationPanel } from "@/features/document-generation/template-studio-activation-panel";
import { getStudioActivationState, listTemplateStudioDrafts } from "@/features/document-generation/template-studio-service";
import { StudioFamilyActivationPanel } from "@/features/document-generation/template-studio-family-activation-panel";

export default async function TemplateLibraryPage() {
  await requireApplicationRole("admin");
  let activationAvailable = true;
  let drafts: Awaited<ReturnType<typeof listTemplateStudioDrafts>> = [];
  let current = { eventId: 0, draftId: null as string | null };
  let familyStates: Record<string, { eventId: number; draftId: string | null }> = {};
  try {
    [drafts, current] = await Promise.all([
      listTemplateStudioDrafts(), getStudioActivationState("global-ats-resume"),
    ]);
    const families = Object.keys(TEMPLATE_REFERENCE_STATUS).filter(kind => kind !== "global-ats-resume");
    const records = await Promise.all(families.map(kind => getStudioActivationState(kind)));
    familyStates = Object.fromEntries(families.map((kind, index) => [kind, records[index]]));
  } catch {
    // A Vercel preview may be built before the pending Studio migrations.
    // Do not imply that its activation controls or snapshots are available.
    activationAvailable = false;
  }
  return <main className="dashboard-page layout-stack">
    <header><p className="dashboard-kicker type-label">Template Studio · Library</p><h1 className="type-heading-1">Document template versions</h1>
      <p>Review the curated application templates and reference status. Existing generated versions remain immutable.</p></header>
    <section className="dashboard-workspace-panel"><h2 className="type-heading-3">Current implementation</h2><code>{V1_TEMPLATE_IMPLEMENTATION_VERSION}</code>
      <p>Reference availability does not certify visual fidelity. Publishing and importing template code require a validated version adapter.</p></section>
    <TemplateStudioDraftForm />
    {activationAvailable ? <><StudioActivationPanel drafts={drafts} current={current}
      runtimeEnabled={process.env.STUDIO_RUNTIME_ENABLED === "true"} />
      <StudioFamilyActivationPanel drafts={drafts} states={familyStates}
        runtimeEnabled={process.env.STUDIO_RUNTIME_ENABLED === "true"} /></> :
      <section className="dashboard-workspace-panel" role="status">
        Studio activation is unavailable until the isolated database migration and release gates are complete.
      </section>}
    <div className="template-library-grid">{Object.entries(TEMPLATE_REFERENCE_STATUS).map(([kind, status]) =>
      <article className="dashboard-workspace-panel" key={kind}><h2 className="type-heading-3">{OUTPUT_TITLES[kind as keyof typeof OUTPUT_TITLES] ?? kind}</h2>
        <p>Reference: {status}</p><p className="type-supporting">Application-managed rendering · searchable PDF · private storage</p></article>)}</div>
    <section className="dashboard-workspace-panel"><h2 className="type-heading-3">Germany: draft sources</h2>
      <p>Lebenslauf and Anschreiben sources are retained for review. Germany rendering and Studio activation require approved entitlements, explicit candidate confirmation, matched references and locale-aware scoring.</p></section>
  </main>;
}
