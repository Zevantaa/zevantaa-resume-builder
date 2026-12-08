import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isGermanyPackage } from "./package-routing";

/** Server-owned catalogue only. Never accept this approval list from a form or cookie. */
export async function loadApprovedPackageCodes(code: unknown): Promise<string[]> {
  if (!isGermanyPackage(code) || typeof code !== "string") return [];
  const { data, error } = await createSupabaseAdminClient().from("package_definitions")
    .select("code").eq("code", code).eq("is_active", true).is("archived_at", null).maybeSingle();
  if (error) throw new Error("Package approval could not be verified.");
  return data?.code === code ? [code] : [];
}
