import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getPackageRouting } from "@/features/document-generation/package-routing";
import { loadApprovedPackageCodes } from "@/features/document-generation/approved-package-service";
import { resolveLinkedClientProfile } from "./contact-profile-service";
import { OUTPUT_TITLES } from "./client-dashboard-view";
import type { PdfOutputKind } from "@/features/document-generation/pdf/pdf-filename";

export type ClientDocumentHistoryItem = {
  id: string;
  title: string;
  version: number;
  status: "superseded" | "outdated";
  generatedAt: string | null;
};
/** Historic document metadata only; retired PDFs are never downloadable
 * through the current-document route. The service never accepts a client ID.
 */
export async function getCurrentClientDocumentHistory(): Promise<ClientDocumentHistoryItem[]> {
  const linked = await resolveLinkedClientProfile();
  if (!linked) return [];
  const db = createSupabaseAdminClient();
  const { data: profile, error: profileError } = await db.from("candidate_profiles")
    .select("selected_package_code").eq("id", linked.profileId).is("archived_at", null).maybeSingle();
  if (profileError || !profile) throw new Error("Document history is unavailable.");
  const approved = await loadApprovedPackageCodes(profile.selected_package_code);
  const routing = getPackageRouting(profile.selected_package_code, approved);
  if (!routing) return [];
  const allowed = new Set<string>(routing.allowedOutputs);
  const { data, error } = await db.from("document_records")
    .select("id, output_kind, version_number, status, generated_at")
    .eq("candidate_profile_id",linked.profileId).eq("origin","generated")
    .in("status",["superseded","outdated"]).eq("is_privacy_masked",false)
    .is("archived_at",null).order("created_at",{ascending:false}).limit(100);
  if (error) throw new Error("Document history could not be loaded.");
  return (data??[]).filter(row=>typeof row.output_kind==="string" && allowed.has(row.output_kind))
    .map(row=>({
      id:row.id as string,
      title:OUTPUT_TITLES[row.output_kind as PdfOutputKind] ?? "Previous document",
      version:row.version_number as number,
      status:row.status as "superseded"|"outdated",
      generatedAt:row.generated_at as string|null,
    }));
}
