"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { queueCurrentResumeReprocessing } from "./resume-reprocessing-service";

export async function reprocessClientResumeAction(_previous:{ok:boolean;message:string},form:FormData):Promise<{ok:boolean;message:string}>{
 const actor=await requireApplicationRole("client");
 if(process.env.NODE_ENV==="production")await (await import("@/lib/security/rate-limit")).enforceRateLimit("resume-review",actor.userId!,20);
 const job=String(form.get("jobId")??""),source=String(form.get("sourceFileId")??""),revision=String(form.get("reviewRevision")??"");
 if(form.get("confirmReprocess")!=="yes"||![job,source].every(x=>/^[a-f0-9-]{36}$/iu.test(x))||revision.length>100)return {ok:false,message:"Reload the review before refreshing your source."};
 try{
  const result=await queueCurrentResumeReprocessing(job,source,revision,form.get("automatic")==="yes");
  if(result.ok&&result.profileId){
   const profileId=result.profileId;
   after(async()=>{try{await (await import("@/features/document-generation/resume-processing-service")).processResumeProcessingJobs(1,profileId);}catch{/* durable scheduler retries */}});
   revalidatePath("/client","layout");
  }
  return {ok:result.ok,message:result.message};
 }catch{return {ok:false,message:"Could not refresh the extraction. Your saved career information was not changed."};}
}
