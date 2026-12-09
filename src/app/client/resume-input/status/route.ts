import { resolveLinkedClientProfile } from "@/features/client-portal/contact-profile-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic="force-dynamic";
export async function GET(){
 const headers={"Cache-Control":"private, no-store, max-age=0"};
 const linked=await resolveLinkedClientProfile();
 if(!linked)return Response.json({ready:false},{status:403,headers});
 const db=createSupabaseAdminClient();
 const {data:p,error}=await db.from("candidate_profiles").select("existing_resume_file_id").eq("id",linked.profileId).is("archived_at",null).maybeSingle();
 if(error||!p?.existing_resume_file_id)return Response.json({ready:false},{status:404,headers});
 const {data:job,error:jobError}=await db.from("resume_processing_jobs").select("status,attempts").eq("candidate_profile_id",linked.profileId).eq("source_file_id",p.existing_resume_file_id).maybeSingle();
 if(jobError)return Response.json({ready:false},{status:503,headers});
 return Response.json({ready:!!job&&(job.status==="needs-input"||job.status==="completed"||job.status==="failed"&&job.attempts>=3)},{headers});
}
