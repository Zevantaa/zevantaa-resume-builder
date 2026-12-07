import { requireApplicationRole } from "@/features/authentication/authorization";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function AdminOnboardingPage() {
  await requireApplicationRole("admin");
  const { data, error } = await createSupabaseAdminClient().from("candidate_profiles")
    .select("id,full_name,career_revision,existing_resume_file_id,gcc_photo_file_id,selected_package_code,onboarding_confirmed_revision,onboarding_confirmed_source,onboarding_confirmed_photo,onboarding_confirmed_package,onboarding_confirmed_at")
    .is("archived_at", null).order("updated_at", { ascending: false }).limit(100);
  if (error) throw new Error("Onboarding records could not be loaded.");
  return <main className="dashboard-page layout-stack"><header><p className="type-label dashboard-kicker">Administrator · Client support</p>
    <h1 className="type-heading-1">Onboarding action centre</h1><p>Latest 100 active profiles. Clients confirm their own career facts; these states come from saved records.</p></header>
    <div className="template-library-grid">{(data ?? []).map(p => {
      const confirmed = p.onboarding_confirmed_revision === p.career_revision && p.onboarding_confirmed_source === p.existing_resume_file_id &&
        p.onboarding_confirmed_photo === p.gcc_photo_file_id && p.onboarding_confirmed_package === p.selected_package_code;
      return <article className="dashboard-workspace-panel" key={p.id}><h2 className="type-heading-3">{p.full_name}</h2>
        <p>{!p.existing_resume_file_id ? "Awaiting resume upload" : confirmed ? "Latest snapshot confirmed" : "Client review or confirmation required"}</p>
        <p className="type-supporting">Package: {p.selected_package_code}</p>
        <p className="type-supporting">Career revision: {p.career_revision}</p>
      </article>;
    })}</div>{!data?.length && <p>No active client profiles.</p>}
  </main>;
}
