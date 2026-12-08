import "server-only";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveLinkedClientProfile } from "@/features/client-portal/contact-profile-service";
import { HELP_CATEGORIES, validateHelpInput, type HelpArticle, type HelpCategory } from "./help-catalog";

const FIELDS="id,title,summary,body,category,audience,keywords,status,revision,updated_at,published_at";
export type SupportRequest = {
  id:string; subject:string; description:string; category:HelpCategory;
  status:"open"|"in-progress"|"resolved"; admin_reply:string|null;
  created_at:string; updated_at:string;
  candidate_profile_id:string;
};

export async function getPublishedHelpArticles(role:"client"|"admin"):Promise<HelpArticle[]> {
  await requireApplicationRole(role);
  const {data,error}=await createSupabaseAdminClient().from("help_articles")
    .select(FIELDS).eq("status","published").in("audience",[role,"both"])
    .order("updated_at",{ascending:false}).limit(300);
  if(error)throw new Error("Knowledge articles could not be loaded.");
  return (data??[]) as HelpArticle[];
}
export async function getAdminKnowledgeArticles():Promise<HelpArticle[]> {
  await requireApplicationRole("admin");
  const {data,error}=await createSupabaseAdminClient().from("help_articles")
    .select(FIELDS).order("updated_at",{ascending:false}).limit(300);
  if(error)throw new Error("Knowledge Desk is unavailable.");
  return (data??[]) as HelpArticle[];
}
export async function saveAdminKnowledgeArticle(
  input:unknown,id:string|null,expectedRevision:number|null,status:"draft"|"published"|"archived",
):Promise<string> {
  const actor=await requireApplicationRole("admin");
  if(!actor.userId)throw new Error("Administrator unavailable.");
  const fields=validateHelpInput(input);
  const db=createSupabaseAdminClient();
  const timestamp=new Date().toISOString();
  if(!id){
    if(expectedRevision!==null)throw new Error("Unexpected revision.");
    const {data,error}=await db.from("help_articles").insert({
      ...fields,status,published_at:status==="published"?timestamp:null,
      created_by_user_id:actor.userId,updated_by_user_id:actor.userId,
    }).select("id").single();
    if(error||!data)throw new Error("Article could not be created.");
    return data.id;
  }
  if(!/^[a-f0-9-]{36}$/iu.test(id)||!Number.isSafeInteger(expectedRevision)||
      expectedRevision===null||expectedRevision<1)throw new Error("Invalid article version.");
  // Compare-and-swap guarantees concurrent edits never silently overwrite another admin.
  const {data:old,error:oldError}=await db.from("help_articles")
    .select("published_at").eq("id",id).eq("revision",expectedRevision).maybeSingle();
  if(oldError||!old)throw new Error("Article changed; refresh before editing.");
  const {data,error}=await db.from("help_articles").update({
    ...fields,status,revision:expectedRevision+1,
    published_at:status==="published"?(old.published_at??timestamp):old.published_at,
    updated_by_user_id:actor.userId,
  }).eq("id",id).eq("revision",expectedRevision).select("id").maybeSingle();
  if(error||!data)throw new Error("Article changed; refresh before editing.");
  return data.id;
}
export async function recordClientHelpFeedback(id:string,helpful:boolean):Promise<void> {
  const linked=await resolveLinkedClientProfile();
  if(!linked||!/^[a-f0-9-]{36}$/iu.test(id))throw new Error("Article unavailable.");
  const db=createSupabaseAdminClient();
  const {data,error}=await db.from("help_articles").select("id")
    .eq("id",id).eq("status","published").in("audience",["client","both"]).maybeSingle();
  if(error||!data)throw new Error("Article unavailable.");
  const result=await db.from("help_article_feedback").upsert({
    article_id:id,candidate_profile_id:linked.profileId,helpful,
    updated_at:new Date().toISOString(),
  },{onConflict:"article_id,candidate_profile_id"});
  if(result.error)throw new Error("Feedback could not be saved.");
}
export async function getHelpFeedbackSummary():Promise<Record<string,{positive:number;negative:number}>> {
  await requireApplicationRole("admin");
  const {data,error}=await createSupabaseAdminClient().from("help_article_feedback")
    .select("article_id,helpful").limit(5000);
  if(error)throw new Error("Knowledge feedback unavailable.");
  const totals:Record<string,{positive:number;negative:number}>={};
  for(const row of data??[]){
    const count=totals[row.article_id]??{positive:0,negative:0};
    if(row.helpful)count.positive++;else count.negative++;
    totals[row.article_id]=count;
  }
  return totals;
}
export async function createClientHelpRequest(input:unknown):Promise<void> {
  const linked=await resolveLinkedClientProfile();
  if(!linked||!input||typeof input!=="object"||Array.isArray(input))
    throw new Error("Support request is invalid.");
  const record=input as Record<string,unknown>;
  if(typeof record.subject!=="string"||record.subject.trim().length<8||record.subject.length>160||
      typeof record.description!=="string"||record.description.trim().length<15||
      record.description.length>3000||!HELP_CATEGORIES.some(c=>c.id===record.category)||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(record.subject+record.description))
    throw new Error("Provide a subject and a clear description.");
  const {error}=await createSupabaseAdminClient().from("help_support_requests").insert({
    candidate_profile_id:linked.profileId,subject:record.subject.trim(),
    description:record.description.trim(),category:record.category,status:"open",
  });
  if(error)throw new Error("Support request could not be submitted.");
}
export async function getClientHelpRequests():Promise<SupportRequest[]> {
  const linked=await resolveLinkedClientProfile();
  if(!linked)return [];
  const {data,error}=await createSupabaseAdminClient().from("help_support_requests")
    .select("id,subject,description,category,status,admin_reply,created_at,updated_at,candidate_profile_id")
    .eq("candidate_profile_id",linked.profileId).order("created_at",{ascending:false}).limit(50);
  if(error)throw new Error("Your support requests could not be loaded.");
  return (data??[]) as SupportRequest[];
}
export async function getAdminHelpRequests():Promise<SupportRequest[]> {
  await requireApplicationRole("admin");
  const {data,error}=await createSupabaseAdminClient().from("help_support_requests")
    .select("id,subject,description,category,status,admin_reply,created_at,updated_at,candidate_profile_id")
    .order("created_at",{ascending:false}).limit(150);
  if(error)throw new Error("Support queue is unavailable.");
  return (data??[]) as SupportRequest[];
}
export async function resolveAdminHelpRequest(
  id:string,status:"open"|"in-progress"|"resolved",reply:string,
):Promise<void> {
  const actor=await requireApplicationRole("admin");
  if(!actor.userId||!/^[a-f0-9-]{36}$/iu.test(id)||reply.length>3000||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(reply))
    throw new Error("Invalid support update.");
  const {data,error}=await createSupabaseAdminClient().from("help_support_requests")
    .update({status,admin_reply:reply.trim()||null,assigned_to_user_id:actor.userId,
      updated_at:new Date().toISOString(),resolved_at:status==="resolved"?new Date().toISOString():null})
    .eq("id",id).select("id").maybeSingle();
  if(error||!data)throw new Error("Support update could not be saved.");
}
