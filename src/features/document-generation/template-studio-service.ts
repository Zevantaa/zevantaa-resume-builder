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

/** Single authorization-checked read for all 13 families. Avoid 13
 * separate round trips whenever an administrator opens Template Studio.
 */
export async function getStudioActivationStates(): Promise<Record<string,StudioActivationState>> {
  const actor=await requireApplicationRole("admin");
  if (!actor.userId) throw new Error("Administrator session unavailable.");
  const {data,error}=await createSupabaseAdminClient().rpc(
    "get_template_studio_latest_activations",{p_actor_id:actor.userId});
  if(error||!Array.isArray(data))throw new Error("Template activation list unavailable.");
  const states:Record<string,StudioActivationState>={};
  for(const row of data){
    if(typeof row.output_kind!=="string"||!Number.isSafeInteger(Number(row.event_id))||
       Number(row.event_id)<1|| (row.draft_id!==null&&typeof row.draft_id!=="string"))
      throw new Error("Template Studio returned an invalid activation record.");
    states[row.output_kind]={eventId:Number(row.event_id),draftId:row.draft_id};
  }
  return states;
}

/** Stage a validated, inert template for a single approved document type.
 * This writes append-only metadata and does not alter existing PDFs.
 */
export async function stageStudioOutputActivation(
  outputKind: string,
  draftId: string | null,
  expectedEventId: number,
): Promise<number> {
  const actor = await requireApplicationRole("admin");
  if (!actor.userId || !Number.isSafeInteger(expectedEventId) || expectedEventId < 0) {
    throw new Error("Invalid administrator or activation revision.");
  }
  const { TEMPLATE_REFERENCE_STATUS } = await import("./template-version");
  if (!Object.hasOwn(TEMPLATE_REFERENCE_STATUS, outputKind)) {
    throw new Error("Unknown document family.");
  }
  const db = createSupabaseAdminClient();
  if (draftId !== null) {
    const { data, error } = await db.from("template_studio_drafts")
      .select("id, content_hash, output_kind, manifest").eq("id", draftId).maybeSingle();
    if (error || !data || data.output_kind !== outputKind) {
      throw new Error("Only matching immutable templates may be staged.");
    }
    const { createStudioDraftSnapshot } = await import("./template-studio-draft");
    const snapshot = createStudioDraftSnapshot(data.manifest);
    if (snapshot.id !== draftId || data.content_hash !== snapshot.contentHash) {
      throw new Error("Template snapshot integrity failed.");
    }
    const { renderAndValidateStudioPreview } = await import(
      "./template-studio-preview-validation");
    await renderAndValidateStudioPreview(snapshot.manifest);
  }
  const { data, error } = await db.rpc("record_template_studio_activation", {
    p_output_kind: outputKind,
    p_draft_id: draftId,
    p_expected_event_id: expectedEventId,
    p_actor_user_id: actor.userId,
  });
  if (error || typeof data !== "number") {
    throw new Error("Template activation revision changed or staging failed.");
  }
  return data;
}

/** Retain the original API for existing integrations and tests. */
export async function stageStudioGlobalAtsActivation(
  draftId: string | null,
  expectedEventId: number,
): Promise<number> {
  return stageStudioOutputActivation("global-ats-resume", draftId, expectedEventId);
}

/** Runtime resolution is server-only, never driven by client identifiers.
 * Jobs use their immutable, enqueue-time pin. A null pin means built-in.
 * Manual admin generation uses the latest approved activation.
 */
export async function getStudioManifestForOutput(
  outputKind: string,
  pinnedDraftId?: string | null,
) {
  if (process.env.STUDIO_RUNTIME_ENABLED !== "true") return null;
  const { TEMPLATE_REFERENCE_STATUS } = await import("./template-version");
  if (!Object.hasOwn(TEMPLATE_REFERENCE_STATUS, outputKind)) {
    throw new Error("Unknown Studio output family.");
  }
  const db = createSupabaseAdminClient();
  let draftId = pinnedDraftId;
  if (draftId === undefined) {
    const { data: activation, error } = await db
      .from("template_studio_activation_events")
      .select("draft_id").eq("output_kind", outputKind)
      .order("id", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error("Active template selection is unavailable.");
    draftId = activation?.draft_id ?? null;
  }
  if (!draftId) return null;
  if (!/^studio-draft-sha256-[a-f0-9]{64}$/u.test(draftId)) {
    throw new Error("Invalid pinned Studio version.");
  }
  const { data, error } = await db.from("template_studio_drafts")
    .select("id, content_hash, output_kind, manifest")
    .eq("id", draftId).maybeSingle();
  if (error || !data || data.output_kind !== outputKind) {
    throw new Error("Pinned Studio template was not found.");
  }
  const { createStudioDraftSnapshot } = await import("./template-studio-draft");
  const snapshot = createStudioDraftSnapshot(data.manifest);
  if (snapshot.id !== draftId || snapshot.contentHash !== data.content_hash) {
    throw new Error("Pinned Studio version has failed integrity checks.");
  }
  return { id: draftId, manifest: snapshot.manifest };
}

export async function getActiveStudioGlobalAtsManifest() {
  return getStudioManifestForOutput("global-ats-resume");
}
