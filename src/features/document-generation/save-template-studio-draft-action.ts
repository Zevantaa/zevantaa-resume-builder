"use server";

import { revalidatePath } from "next/cache";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { saveTemplateStudioDraft } from "./template-studio-service";
import { StudioDraftValidationError } from "./template-studio-draft.ts";

export type StudioDraftActionState = {
  status: "idle" | "success" | "error";
  message: string;
  draftId?: string;
};

export async function saveTemplateStudioDraftAction(
  _previous: StudioDraftActionState,
  form: FormData,
): Promise<StudioDraftActionState> {
  const actor = await requireApplicationRole("admin");
  // Fail closed on unexpected inputs, including submitted binary uploads. Only
  // the inert JSON manifest is accepted; a client does not select the actor.
  if ([...form.keys()].filter(key => !key.startsWith("$ACTION_")).some(key => key !== "manifest") ||
      form.getAll("manifest").length !== 1) {
    return { status: "error", message: "Only one template manifest is accepted." };
  }
  const source = form.get("manifest");
  if (typeof source !== "string" || Buffer.byteLength(source, "utf8") > 24576 || !source.trim()) {
    return { status: "error", message: "Upload a JSON design manifest no larger than 24 KB." };
  }
  try {
    if (process.env.NODE_ENV === "production") {
      const { enforceRateLimit } = await import("@/lib/security/rate-limit");
      await enforceRateLimit("career-save", actor.userId!, 12);
    }
    const snapshot = await saveTemplateStudioDraft(JSON.parse(source));
    revalidatePath("/admin/templates");
    return {
      status: "success",
      message: "Immutable design draft saved. Fictional PDF preview is available; publishing is not yet enabled.",
      draftId: snapshot.id,
    };
  } catch (error) {
    if (error instanceof StudioDraftValidationError || error instanceof SyntaxError) {
      return {
        status: "error",
        message: error instanceof StudioDraftValidationError ? error.message : "Template JSON is invalid.",
      };
    }
    return { status: "error", message: "Draft was not saved. Check the Studio schema and try again." };
  }
}
