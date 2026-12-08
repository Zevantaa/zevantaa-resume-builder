import Link from "next/link";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { V1_TEMPLATE_IMPLEMENTATION_VERSION, TEMPLATE_REFERENCE_STATUS } from "@/features/document-generation/template-version";
import { OUTPUT_TITLES } from "@/features/client-portal/client-dashboard-view";
import { TemplateStudioDraftForm } from "@/features/document-generation/template-studio-draft-form";
import { StudioActivationPanel } from "@/features/document-generation/template-studio-activation-panel";
import { getStudioActivationStates, listTemplateStudioDrafts } from "@/features/document-generation/template-studio-service";
import { StudioFamilyActivationPanel } from "@/features/document-generation/template-studio-family-activation-panel";

export default async function TemplateLibraryPage({searchParams}: {searchParams: Promise<{format?: string}>}) {
  const {format} = await searchParams;
  const selected = Object.keys(TEMPLATE_REFERENCE_STATUS).find(kind => kind === format);
  await requireApplicationRole("admin");
  let activationAvailable = true;
  let drafts: Awaited<ReturnType<typeof listTemplateStudioDrafts>> = [];
  let current = { eventId: 0, draftId: null as string | null };
  let familyStates: Record<string, { eventId: number; draftId: string | null }> = {};
  try {
    const [savedDrafts, states] = await Promise.all([
      listTemplateStudioDrafts(), getStudioActivationStates(),
    ]);
    drafts=savedDrafts;
    current=states["global-ats-resume"]??{eventId:0,draftId:null};
    familyStates=Object.fromEntries(Object.keys(TEMPLATE_REFERENCE_STATUS)
      .filter(kind=>kind!=="global-ats-resume")
      .map(kind=>[kind,states[kind]??{eventId:0,draftId:null}]));
  } catch {
    // A Vercel preview may be built before the pending Studio migrations.
    // Do not imply that its activation controls or snapshots are available.
    activationAvailable = false;
  }
  return <div className="dashboard-page layout-stack">
    <header className="final-studio-heading"><div><p className="dashboard-kicker type-label">Content & design</p><h1 className="type-heading-1">Template Studio</h1><p>Choose a document design, customize it and review a sample before publishing.</p></div>{selected && <Link href="/admin/templates" className="dashboard-text-link">Back to template gallery</Link>}</header>
    {!selected ? <div className="template-library-grid">{Object.entries(TEMPLATE_REFERENCE_STATUS).map(([kind]) =>
      <article className="dashboard-workspace-panel final-template-card" key={kind}>
        <div className="final-template-thumbnail" aria-hidden="true"><div className="final-template-paper"><b>Alex Morgan</b><small>Professional profile</small>{[0,1,2,3].map(i=><div key={i}><strong>{["Summary","Experience","Education","Skills"][i]}</strong><span/><span/><span/></div>)}</div></div>
        <h2 className="type-heading-4">{OUTPUT_TITLES[kind as keyof typeof OUTPUT_TITLES] ?? kind}</h2>
        <p className="type-supporting">{kind.includes("letter") || kind.includes("anschreiben") ? "Cover letter" : "Resume"} · Layout illustration</p>
        <Link className="dashboard-primary-link type-button" href={{pathname:"/admin/templates",query:{format:kind}}}>Customize design</Link>
      </article>)}</div> : <TemplateStudioDraftForm key={selected} initialKind={selected} />}
    <details className="dashboard-workspace-panel"><summary className="type-button">Publish or restore a saved design</summary>
    {activationAvailable ? <><StudioActivationPanel drafts={drafts} current={current}
      runtimeEnabled={process.env.STUDIO_RUNTIME_ENABLED === "true"} />
      <StudioFamilyActivationPanel drafts={drafts} states={familyStates}
        runtimeEnabled={process.env.STUDIO_RUNTIME_ENABLED === "true"} /></> :
      <p role="status">Publishing is currently unavailable. You can still prepare a draft.</p>}
    </details>
    <details className="dashboard-workspace-panel"><summary className="type-button">Advanced information</summary><p>Application version: <code>{V1_TEMPLATE_IMPLEMENTATION_VERSION}</code></p><p>Germany documents require approved entitlements and confirmed candidate details.</p></details>
  </div>;
}
