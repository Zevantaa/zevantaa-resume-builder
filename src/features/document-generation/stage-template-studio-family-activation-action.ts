"use server";

import { revalidatePath } from "next/cache";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { TEMPLATE_REFERENCE_STATUS } from "./template-version";
import { stageStudioOutputActivation } from "./template-studio-service";

export type FamilyActivationState = {
  status: "idle" | "success" | "error"; message: string; eventId?: number;
};
export async function stageStudioFamilyActivationAction(
  _previous: FamilyActivationState, form: FormData,
): Promise<FamilyActivationState> {
  const actor = await requireApplicationRole("admin");
  const keys = [...form.keys()].filter(key => !key.startsWith("$ACTION_"));
  if (!actor.userId || keys.some(key => !["outputKind","draftId","expectedEventId"].includes(key)) ||
      form.getAll("outputKind").length !== 1 ||
      form.getAll("draftId").length !== 1 ||
      form.getAll("expectedEventId").length !== 1) {
    return {status:"error",message:"Invalid Template Studio request."};
  }
  const kind = form.get("outputKind");
  const id = form.get("draftId");
  const rev = form.get("expectedEventId");
  if (typeof kind !== "string" || !Object.hasOwn(TEMPLATE_REFERENCE_STATUS, kind) ||
      kind === "global-ats-resume" || typeof id !== "string" ||
      (id !== "" && !/^studio-draft-sha256-[a-f0-9]{64}$/u.test(id)) ||
      typeof rev !== "string" || !/^(0|[1-9][0-9]{0,14})$/u.test(rev)) {
    return {status:"error",message:"Unknown template family, version or activation revision."};
  }
  try {
    if (process.env.NODE_ENV === "production") {
      await (await import("@/lib/security/rate-limit")).enforceRateLimit("studio-admin", actor.userId, 12);
    }
    const eventId = await stageStudioOutputActivation(kind,id || null,Number(rev));
    revalidatePath("/admin/templates");
    return {status:"success",eventId,
      message:id ? "Validated template version staged. Historical documents remain unchanged."
        : "Built-in template restored for future generation. Historical documents remain unchanged."};
  } catch (error) {
    if (process.env.ZEVANTAA_LOCAL_E2E === "1" &&
        process.env.DEPLOYMENT_ENV === "local" &&
        process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:54321") {
      return { status:"error", message:"Isolated Studio staging QA: " +
        (error instanceof Error ? error.message.slice(0,160) : "unknown") };
    }
    return {status:"error",message:"Template staging failed. Refresh and check the draft, authorization and current revision."};
  }
}
