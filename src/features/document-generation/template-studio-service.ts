import "server-only";

import { requireApplicationRole } from "@/features/authentication/authorization";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createStudioDraftSnapshot, type StudioDraftSnapshot } from "./template-studio-draft";

/**
 * Admin-only immutable draft persistence. No activation, import of executable
 * markup or template selection by generation workers is exposed here.
 */
export async function saveTemplateStudioDraft(input: unknown): Promise<StudioDraftSnapshot> {
  const actor = await requireApplicationRole("admin");
  if (!actor.userId) throw new Error("Administrator session unavailable.");
  const snapshot = createStudioDraftSnapshot(input);
  const db = createSupabaseAdminClient();
  const row = {
    id: snapshot.id,
    content_hash: snapshot.contentHash,
    output_kind: snapshot.manifest.outputKind,
    title: snapshot.manifest.title,
    schema_version: 1,
    manifest: snapshot.manifest,
    status: "draft",
    created_by_user_id: actor.userId,
  };
  const { error } = await db.from("template_studio_drafts").insert(row);
  if (error && error.code !== "23505") {
    throw new Error("Template draft could not be saved.");
  }
  if (error?.code === "23505") {
    // Race-safe idempotency: a repeated upload of identical validated content
    // is a read-only operation. Never update or overwrite an existing snapshot.
    const result = await db.from("template_studio_drafts")
      .select("id, content_hash, output_kind, manifest, status")
      .eq("id", snapshot.id).maybeSingle();
    if (result.error || !result.data ||
        result.data.content_hash !== snapshot.contentHash ||
        result.data.output_kind !== snapshot.manifest.outputKind ||
        result.data.status !== "draft") {
      throw new Error("Existing template snapshot did not match the requested draft.");
    }
  }
  return snapshot;
}

export async function listTemplateStudioDrafts(): Promise<{
  id: string; title: string; outputKind: string; createdAt: string;
}[]> {
  await requireApplicationRole("admin");
  const { data, error } = await createSupabaseAdminClient()
    .from("template_studio_drafts")
    .select("id, title, output_kind, created_at")
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("Template draft list is unavailable.");
  return (data ?? []).map(row => ({
    id: row.id, title: row.title, outputKind: row.output_kind, createdAt: row.created_at,
  }));
}

/** Activation metadata is separate from immutable drafts and historical PDFs.
 * The runtime requires the separately reviewed STUDIO_RUNTIME_ENABLED feature
 * switch; recording an activation does not silently alter any generated file.
 */
export type StudioActivationState = {
  eventId: number;
  draftId: string | null;
};
const EMPTY_ACTIVATION: StudioActivationState = { eventId: 0, draftId: null };

export async function getStudioActivationState(
  outputKind: string,
): Promise<StudioActivationState> {
  await requireApplicationRole("admin");
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("template_studio_activation_events")
    .select("id, draft_id").eq("output_kind", outputKind)
    .order("id", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Template activation history is unavailable.");
  return data ? { eventId: Number(data.id), draftId: data.draft_id } : EMPTY_ACTIVATION;
}

/** Only the Global ATS family has a verified canonical-data-preserving adapter.
 * Other output kinds cannot be activated until equivalent adapters are tested.
 */
export async function stageStudioGlobalAtsActivation(
  draftId: string | null,
  expectedEventId: number,
): Promise<number> {
  const actor = await requireApplicationRole("admin");
  if (!actor.userId || !Number.isSafeInteger(expectedEventId) || expectedEventId < 0) {
    throw new Error("Invalid administrator or activation revision.");
  }
  const db = createSupabaseAdminClient();
  if (draftId !== null) {
    const { data, error } = await db.from("template_studio_drafts")
      .select("id, output_kind, manifest").eq("id", draftId).maybeSingle();
    if (error || !data || data.output_kind !== "global-ats-resume") {
      throw new Error("Only validated Global ATS templates may be staged.");
    }
    const { validateStudioDraft } = await import("./template-studio-draft");
    const manifest = validateStudioDraft(data.manifest);
    if (manifest.outputKind !== "global-ats-resume") {
      throw new Error("Template output classification changed.");
    }
    // Publishing is never based on schema validation alone: render real
    // fictional PDF bytes, verify paper bounds, text and sample watermark.
    const { renderAndValidateStudioPreview } = await import(
      "./template-studio-preview-validation");
    await renderAndValidateStudioPreview(manifest);
  }
  const { data, error } = await db.rpc("record_template_studio_activation", {
    p_output_kind: "global-ats-resume",
    p_draft_id: draftId,
    p_expected_event_id: expectedEventId,
    p_actor_user_id: actor.userId,
  });
  if (error || typeof data !== "number") {
    throw new Error("Activation revision changed or the template could not be staged.");
  }
  return data;
}

/** Internal worker reads require a server secret and never accept user-selected
 * candidate IDs, paths, output kinds, or executable manifest content.
 */
export async function getActiveStudioGlobalAtsManifest() {
  if (process.env.STUDIO_RUNTIME_ENABLED !== "true") return null;
  const db = createSupabaseAdminClient();
  const { data: latest, error: historyError } = await db
    .from("template_studio_activation_events")
    .select("draft_id").eq("output_kind", "global-ats-resume")
    .order("id", { ascending: false }).limit(1).maybeSingle();
  if (historyError) throw new Error("Global ATS template selection is unavailable.");
  if (!latest?.draft_id) return null;
  const { data, error } = await db.from("template_studio_drafts")
    .select("manifest").eq("id", latest.draft_id).single();
  if (error || !data) throw new Error("Active immutable template is missing.");
  const { validateStudioDraft } = await import("./template-studio-draft");
  const manifest = validateStudioDraft(data.manifest);
  if (manifest.outputKind !== "global-ats-resume") {
    throw new Error("Active Studio template has an incompatible output kind.");
  }
  return { id: latest.draft_id as string, manifest };
}
