import "server-only";
import { createHash } from "node:crypto";

import { resolveLinkedClientProfile } from "@/features/client-portal/contact-profile-service";
import { RESUME_LIMIT_BYTES, hasSupportedFileSignature } from "@/features/client-portal/intake-file-validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ResumeExtractionResult } from "@/types/resume-extraction";

import { extractionFailure, extractResumeTextFromBytes, type ResumeSourceBytes } from "./extract-resume-text";

const PRIVATE_BUCKET = "candidate-intake-private";

/**
 * Authorized entry point. The caller supplies no profile ID, file ID, bucket,
 * or object key; each is resolved from the active client's linked profile.
 */
export async function extractCurrentClientSourceResume(): Promise<ResumeExtractionResult> {
  const linked = await resolveLinkedClientProfile();
  if (!linked) return extractionFailure(null, null, null, "source-unavailable");

  return extractProfileSourceResume(linked.profileId);
}

/** Internal only: the profile ID must first be resolved by an authorized server path. */
export async function extractProfileSourceResume(profileId: string): Promise<ResumeExtractionResult> {
  const source = await readProfileSourceResume(profileId);
  return "bytes" in source ? extractResumeTextFromBytes(source) : source;
}

/** Download only the authenticated client's current original, not a caller-selected object. */
export async function downloadCurrentClientSourceResume(expectedFileId: string): Promise<ResumeSourceBytes | null> {
  const linked = await resolveLinkedClientProfile();
  if (!linked || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu.test(expectedFileId)) return null;
  const source=await readProfileSourceResume(linked.profileId,expectedFileId);
  if (!("bytes" in source)) return null;
  const mime: Record<string,string> = {pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
  if (!Object.hasOwn(mime,source.sourceExtension) || mime[source.sourceExtension]!==source.sourceMimeType ||
      !hasSupportedFileSignature(source.bytes,source.sourceExtension)) return null;
  return source;
}

/** Shared authorized byte loader. Never returns a signed/public URL. */
async function readProfileSourceResume(profileId: string, expectedFileId?: string): Promise<ResumeSourceBytes | ResumeExtractionResult> {
  const supabase = createSupabaseAdminClient();
  const { data: profile, error: profileError } = await supabase
    .from("candidate_profiles")
    .select("existing_resume_file_id")
    .eq("id", profileId)
    .is("archived_at", null)
    .maybeSingle();
  if (profileError || !profile?.existing_resume_file_id) {
    return extractionFailure(null, null, null, "source-unavailable");
  }

  const fileId = profile.existing_resume_file_id;
  if(expectedFileId && expectedFileId!==fileId) return extractionFailure(null,null,null,"source-unavailable");
  const { data: file, error: fileError } = await supabase
    .from("file_records")
    .select("id, candidate_profile_id, purpose, status, access_level, mime_type, file_extension, size_bytes, stored_file_name, storage_bucket_name, storage_object_key, content_sha256")
    .eq("id", fileId)
    .eq("candidate_profile_id", profileId)
    .eq("purpose", "source-resume")
    .eq("status", "available")
    .is("archived_at", null)
    .maybeSingle();
  if (fileError || !file) {
    return extractionFailure(fileId, null, null, "source-unavailable");
  }

  const expectedName = `${file.id}.${file.file_extension}`;
  const expectedKey = `${profileId}/source-resume/${expectedName}`;
  if (file.candidate_profile_id !== profileId || file.purpose !== "source-resume" ||
      file.status !== "available" || file.access_level !== "private" ||
      file.storage_bucket_name !== PRIVATE_BUCKET || file.stored_file_name !== expectedName ||
      file.storage_object_key !== expectedKey || !Number.isSafeInteger(file.size_bytes) ||
      file.size_bytes <= 0 || file.size_bytes > RESUME_LIMIT_BYTES) {
    return extractionFailure(fileId, file.mime_type, file.file_extension, "unsafe-storage-reference");
  }

  const { data: bucket, error: bucketError } = await supabase.storage.getBucket(PRIVATE_BUCKET);
  if (bucketError || !bucket || bucket.public) {
    return extractionFailure(fileId, file.mime_type, file.file_extension, "unsafe-storage-reference");
  }
  const { data: object, error: downloadError } = await supabase.storage
    .from(PRIVATE_BUCKET)
    .download(expectedKey);
  if (downloadError || !object) {
    return extractionFailure(fileId, file.mime_type, file.file_extension, "source-unavailable");
  }
  const bytes = new Uint8Array(await object.arrayBuffer());
  if (bytes.length !== file.size_bytes || (file.content_sha256 != null && createHash("sha256").update(bytes).digest("hex")!==file.content_sha256)) {
    return extractionFailure(fileId, file.mime_type, file.file_extension, "invalid-file");
  }
  // A replacement during download makes the result stale. Re-read the current pointer.
  const current=await supabase.from("candidate_profiles").select("existing_resume_file_id").eq("id",profileId).is("archived_at",null).maybeSingle();
  if(current.error||current.data?.existing_resume_file_id!==fileId)return extractionFailure(fileId,file.mime_type,file.file_extension,"source-unavailable");
  return {
    sourceFileId: fileId,
    sourceMimeType: file.mime_type,
    sourceExtension: file.file_extension,
    bytes,
  };
}
