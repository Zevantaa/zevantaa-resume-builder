import { requireApplicationRole } from "@/features/authentication/authorization";
import { V1_TEMPLATE_IMPLEMENTATION_VERSION, TEMPLATE_REFERENCE_STATUS } from "@/features/document-generation/template-version";
import { OUTPUT_TITLES } from "@/features/client-portal/client-dashboard-view";
import { TemplateStudioDraftForm } from "@/features/document-generation/template-studio-draft-form";

export default async function TemplateLibraryPage() {
  await requireApplicationRole("admin");
  return <main className="dashboard-page layout-stack">
    <header><p className="dashboard-kicker type-label">Template Studio · Library</p><h1 className="type-heading-1">Document template versions</h1>
      <p>Review the curated application templates and reference status. Existing generated versions remain immutable.</p></header>
    <section className="dashboard-workspace-panel"><h2 className="type-heading-3">Current implementation</h2><code>{V1_TEMPLATE_IMPLEMENTATION_VERSION}</code>
      <p>Reference availability does not certify visual fidelity. Publishing and importing template code require a validated version adapter.</p></section>
    <TemplateStudioDraftForm />
    <div className="template-library-grid">{Object.entries(TEMPLATE_REFERENCE_STATUS).map(([kind, status]) =>
      <article className="dashboard-workspace-panel" key={kind}><h2 className="type-heading-3">{OUTPUT_TITLES[kind as keyof typeof OUTPUT_TITLES] ?? kind}</h2>
        <p>Reference: {status}</p><p className="type-supporting">Application-managed rendering · searchable PDF · private storage</p></article>)}</div>
    <section className="dashboard-workspace-panel"><h2 className="type-heading-3">Germany: draft sources</h2>
      <p>Lebenslauf and Anschreiben sources are retained for review. Germany generation remains disabled pending approved entitlement, master validation and locale-aware scoring.</p></section>
  </main>;
}
