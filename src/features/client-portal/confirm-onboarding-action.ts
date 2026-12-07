"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getClientOnboarding } from "./onboarding-service";

export async function confirmOnboardingAction(form: FormData) {
  const actor = await requireApplicationRole("client");
  const state = await getClientOnboarding();
  if (state.stage !== "confirm" || form.get("confirm") !== "yes" || Number(form.get("revision")) !== state.revision ||
      form.get("sourceId") !== (state.sourceId ?? "") || form.get("photoId") !== (state.photoId ?? "") || form.get("packageCode") !== state.packageCode) {
    redirect("/client/onboarding?result=review-required");
  }
  const { data, error } = await createSupabaseAdminClient().rpc("confirm_client_onboarding", {
    p_profile_id: state.profileId, p_actor_id: actor.userId, p_revision: state.revision,
    p_source: state.sourceId, p_photo: state.photoId, p_package: state.packageCode,
  });
  if (error || data !== true) redirect("/client/onboarding?result=changed");
  revalidatePath("/client", "layout");
  redirect("/client");
}
