"use server";
import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getClientOnboarding } from "./onboarding-service";
import { revalidatePath } from "next/cache";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { REGIONAL_GROUPS, type RegionalGroup } from "./regional-deferral";
import { saveRegionalDeferral } from "./regional-deferral-service";

export async function deferRegionalGroupAction(form: FormData): Promise<void> {
  const actor = await requireApplicationRole("client");
  const keys = [...form.keys()].filter(key => !key.startsWith("$ACTION_"));
  if (!actor.userId || keys.length !== 5 ||
      keys.some(key => !["group","revision","sourceId","packageCode","defer"].includes(key)) ||
      ["group","revision","sourceId","packageCode","defer"].some(key => form.getAll(key).length !== 1)) {
    redirect("/client/onboarding?result=review-required");
  }
  const group = form.get("group");
  const revision = form.get("revision");
  const sourceId = form.get("sourceId");
  const packageCode = form.get("packageCode");
  const defer = form.get("defer");
  if (typeof group !== "string" || (group !== "all" && !Object.hasOwn(REGIONAL_GROUPS,group)) ||
      typeof revision !== "string" || !/^(0|[1-9]\d{0,14})$/u.test(revision) ||
      typeof sourceId !== "string" || !/^[a-f\d-]{36}$/iu.test(sourceId) ||
      typeof packageCode !== "string" || packageCode.length > 100 ||
      (defer !== "yes" && defer !== "no")) {
    redirect("/client/onboarding?result=review-required");
  }
  if (process.env.NODE_ENV === "production") {
    await (await import("@/lib/security/rate-limit")).enforceRateLimit("career-save",actor.userId,40);
  }
  const state = await getClientOnboarding();
  if (state.revision !== Number(revision) || state.sourceId !== sourceId || state.packageCode !== packageCode ||
      !["regional","deferred","complete"].includes(state.stage)) redirect("/client/onboarding?result=changed");
  const saved = await saveRegionalDeferral({
    group: group as RegionalGroup | "all", revision: Number(revision), sourceId,
    packageCode, defer: defer === "yes",
  });
  if (!saved) redirect("/client/onboarding?result=changed");
  if (group === "all" && defer === "yes") {
    const {data,error} = await createSupabaseAdminClient().rpc("confirm_client_onboarding", {
      p_profile_id:state.profileId,p_actor_id:actor.userId,p_revision:state.revision,
      p_source:state.sourceId,p_photo:state.photoId,p_package:state.packageCode,
    });
    if(error || data !== true) redirect("/client/onboarding?result=changed");
  }
  revalidatePath("/client","layout");
  redirect(group === "all" && defer === "yes" ? "/client" : "/client/onboarding");
}
