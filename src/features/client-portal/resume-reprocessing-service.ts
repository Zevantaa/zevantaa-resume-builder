import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isCurrentResumeReview } from "@/features/document-generation/resume-engine-version";
import { resolveLinkedClientProfile } from "./contact-profile-service";

/** Only the unconfirmed CURRENT source job can be reset. No canonical facts or
 * file records are touched. The previous draft remains in the row until a new
 * lease completes. Conditional update prevents a concurrent confirmation from
 * being overwritten. A stale browser cannot reset a new revision. */
export async function queueCurrentResumeReprocessing(expectedJobId:string,expectedSourceId:string,expectedRevision:string,automatic:boolean):Promise<{ok:boolean;profileId?:string;message:string}> {
 const linked=await resolveLinkedClientProfile();
 if(!linked)return {ok:false,message:"Your linked profile is unavailable."};
 const db=createSupabaseAdminClient();
 const {data:profile,error:profileError}=await db.from("candidate_profiles").select("existing_resume_file_id").eq("id",linked.profileId).is("archived_at",null).maybeSingle();
 if(profileError||profile?.existing_resume_file_id!==expectedSourceId)return {ok:false,message:"Your current resume changed. Reload and try again."};
 const [jobResult,reviewResult]=await Promise.all([
  db.from("resume_processing_jobs").select("id,status,updated_at,structured_result,input_confirmed_at").eq("id",expectedJobId).eq("candidate_profile_id",linked.profileId).eq("source_file_id",expectedSourceId).maybeSingle(),
  db.from("profile_resume_reviews").select("id").eq("candidate_profile_id",linked.profileId).eq("source_file_id",expectedSourceId).limit(1),
 ]);
 const job=jobResult.data;
 if(jobResult.error||reviewResult.error||!job||job.input_confirmed_at||(reviewResult.data?.length??0)>0)return {ok:false,message:"A confirmed or unavailable source cannot be reprocessed. Existing profile details are unchanged."};
 if(job.status==="pending"||job.status==="processing")return {ok:true,profileId:linked.profileId,message:"Your resume is already being processed."};
 const structured=job.structured_result as {reviewRevision?:unknown}|null;
 const current=isCurrentResumeReview(structured);
 if(automatic&&current)return {ok:false,message:"Your extraction is already current. Reload to review it."};
 if(job.status!=="needs-input"&&job.status!=="failed")return {ok:false,message:"Only an unfinished review can be reprocessed."};
 if(expectedRevision!==(current?String(structured?.reviewRevision):""))return {ok:false,message:"This review has changed. Reload and try again."};
 const now=new Date().toISOString();
 const {data:queued,error}=await db.from("resume_processing_jobs").update({
   status:"pending",attempts:0,lease_token:null,lease_until:null,next_attempt_at:now,completed_at:null,last_error_code:null,updated_at:now,
 }).eq("id",job.id).eq("candidate_profile_id",linked.profileId).eq("source_file_id",expectedSourceId).eq("status",job.status).eq("updated_at",job.updated_at).is("input_confirmed_at",null).select("id").maybeSingle();
 if(error||!queued)return {ok:false,message:"The review changed while refreshing. Reload and try again."};
 return {ok:true,profileId:linked.profileId,message:"Refreshing your resume with the latest extraction engine. Previously saved career details are unchanged."};
}
