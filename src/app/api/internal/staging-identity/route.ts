import { createHash, timingSafeEqual } from "node:crypto";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: Request) {
  const denied = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (process.env.DEPLOYMENT_ENV !== "preview" || process.env.VERCEL_ENV !== "preview") return denied();
  const secret = process.env.ZEVANTAA_STAGING_E2E_TOKEN;
  const token = request.headers.get("authorization");
  if (!secret || secret.length < 32 || !token?.startsWith("Bearer ")) return denied();
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(secret), digest(token.slice(7)))) return denied();
  try {
    const origin = new URL(getSupabasePublicConfig().url).origin;
    if (origin === "https://fzltowzpfrnuxxxrzuih.supabase.co") return denied();
    return Response.json({ environment: "preview", supabaseOrigin: origin, commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null },
      { headers: { "Cache-Control": "private, no-store" } });
  } catch { return denied(); }
}
