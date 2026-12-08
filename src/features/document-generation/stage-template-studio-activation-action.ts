"use server";

import { revalidatePath } from "next/cache";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { stageStudioGlobalAtsActivation } from "./template-studio-service";

export type StudioActivationActionState = {
  status: "idle" | "success" | "error";
  message: string;
  eventId?: number;
};
export async function stageStudioActivationAction(
  _previous: StudioActivationActionState,
  form: FormData,
): Promise<StudioActivationActionState> {
  const actor = await requireApplicationRole("admin");
  if (!actor.userId ||
      form.getAll("draftId").length !== 1 ||
      form.getAll("expectedEventId").length !== 1 ||
      [...form.keys()].filter(key => !key.startsWith("$ACTION_")).some(key => !["draftId", "expectedEventId"].includes(key))) {
    return { status: "error", message: "Invalid activation request." };
  }
  const id = form.get("draftId");
  const expected = form.get("expectedEventId");
  if (typeof id !== "string" || typeof expected !== "string" ||
      !/^(0|[1-9][0-9]{0,14})$/u.test(expected) ||
      (id.length !== 0 && !/^studio-draft-sha256-[a-f0-9]{64}$/u.test(id))) {
    return { status: "error", message: "Invalid template or stale version." };
  }
  try {
    if (process.env.NODE_ENV === "production") {
      await (await import("@/lib/security/rate-limit")).enforceRateLimit(
        "career-save", actor.userId, 8);
    }
    const eventId = await stageStudioGlobalAtsActivation(
      id || null, Number(expected));
    revalidatePath("/admin/templates");
    return { status: "success", eventId,
      message: id ? "Global ATS version staged. Existing PDFs are unchanged. Production routing requires the release switch."
        : "Built-in Global ATS version restored for future generation. Existing PDFs are unchanged." };
  } catch {
    return { status: "error",
      message: "Activation was not recorded. Refresh the page and verify the immutable draft and administrator access." };
  }
}
