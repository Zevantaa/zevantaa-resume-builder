import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveLinkedClientProfile } from "./contact-profile-service";
import { REGIONAL_GROUPS, type RegionalGroup } from "./regional-deferral";

export type RegionalDeferral = { skipAll: boolean; skippedGroups: RegionalGroup[] };
export const EMPTY_DEFERRAL: RegionalDeferral = { skipAll: false, skippedGroups: [] };

/** A deferral never changes career_revision or confirmation; stale source/package records are ignored. */
export async function getRegionalDeferral(
  profileId: string, sourceId: string | null, packageCode: string,
): Promise<RegionalDeferral> {
  if (!sourceId) return EMPTY_DEFERRAL;
  const { data, error } = await createSupabaseAdminClient()
    .from("client_regional_deferrals")
    .select("source_file_id, package_code, skipped_groups, skip_all")
    .eq("candidate_profile_id", profileId).maybeSingle();
  if (error) throw new Error("Regional deferral status is unavailable.");
  if (!data || data.source_file_id !== sourceId || data.package_code !== packageCode) return EMPTY_DEFERRAL;
  return { skipAll: data.skip_all === true,
    skippedGroups: Array.isArray(data.skipped_groups)
      ? data.skipped_groups.filter((id: string): id is RegionalGroup => Object.hasOwn(REGIONAL_GROUPS,id))
      : [] };
}

/** The RPC serializes edits against profile changes and verifies the linked client again. */
export async function saveRegionalDeferral(
  input: { revision: number; sourceId: string; packageCode: string; group: RegionalGroup | "all"; defer: boolean },
): Promise<boolean> {
  const linked = await resolveLinkedClientProfile();
  if (!linked || !Number.isSafeInteger(input.revision) || input.revision < 0 ||
      !input.sourceId || !input.packageCode ||
      (input.group !== "all" && !Object.hasOwn(REGIONAL_GROUPS,input.group))) return false;
  const {data,error} = await createSupabaseAdminClient().rpc("save_client_regional_deferral",{
    p_profile_id: linked.profileId, p_actor_id: linked.userId,
    p_expected_revision: input.revision, p_source_id: input.sourceId,
    p_package_code: input.packageCode, p_group: input.group, p_defer: input.defer,
  });
  if (error) throw new Error("Regional preference could not be saved.");
  return data === true;
}
