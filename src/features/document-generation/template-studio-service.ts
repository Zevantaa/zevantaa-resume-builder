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
        result.data.status !== "draft" ||
        JSON.stringify(result.data.manifest) !== JSON.stringify(snapshot.manifest)) {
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
