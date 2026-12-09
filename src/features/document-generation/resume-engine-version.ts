/** Bump on any extraction or proposal-structure change; old drafts must not be confirmed. */
export const RESUME_ENGINE_VERSION="resume-engine-v2.1";
export function isCurrentResumeReview(value:unknown):boolean {
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const v=value as Record<string,unknown>;
 return v.engineVersion===RESUME_ENGINE_VERSION&&typeof v.reviewRevision==="string"&&v.reviewRevision.length>0;
}
