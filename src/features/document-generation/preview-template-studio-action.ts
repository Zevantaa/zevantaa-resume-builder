"use server";

import { requireApplicationRole } from "@/features/authentication/authorization";
import { renderAndValidateStudioPreview } from "./template-studio-preview-validation";
import { StudioDraftValidationError } from "./template-studio-draft.ts";

export type StudioPreviewState = {
  status: "idle" | "ready" | "error";
  message: string;
  pageCount?: number;
  pdfBase64?: string;
};

/** Admin-only, in-memory fictional PDF preview; never reads a candidate. */
export async function previewTemplateStudioAction(
  _previous: StudioPreviewState, form: FormData,
): Promise<StudioPreviewState> {
  const actor = await requireApplicationRole("admin");
  if (form.getAll("manifest").length !== 1 ||
      [...form.keys()].filter(key => !key.startsWith("$ACTION_")).some(key => key !== "manifest")) {
    return { status: "error", message: "Only a single static JSON manifest is accepted." };
  }
  const source=form.get("manifest");
  if (typeof source !== "string" || !source.trim() ||
      Buffer.byteLength(source,"utf8") > 24576) {
    return { status: "error", message: "Provide a JSON manifest no larger than 24 KB." };
  }
  try {
    if (process.env.NODE_ENV === "production") {
      const { enforceRateLimit } = await import("@/lib/security/rate-limit");
      await enforceRateLimit("studio-admin", actor.userId!, 12);
    }
    const { bytes, pageCount } = await renderAndValidateStudioPreview(JSON.parse(source));
    return {
      status: "ready",
      message: "Fictional PDF preview validated. This does not publish the template.",
      pageCount, pdfBase64: bytes.toString("base64"),
    };
  } catch(error) {
    if (error instanceof StudioDraftValidationError || error instanceof SyntaxError) {
      return { status:"error", message:error instanceof StudioDraftValidationError
        ? error.message : "Template JSON is malformed." };
    }
    if (process.env.ZEVANTAA_LOCAL_E2E === "1" &&
        process.env.DEPLOYMENT_ENV === "local" &&
        process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:54321") {
      // Disposable synthetic-only Auth/Storage CI. Never include credentials,
      // real candidate contents, PDF bytes or provider responses in diagnostics.
      return { status:"error", message:"Isolated preview QA: " +
        (error instanceof Error ? error.message.slice(0,180) : "unclassified failure") };
    }
    return { status:"error", message:"Preview could not be rendered or validated." };
  }
}
