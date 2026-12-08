"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { HELP_CATEGORIES } from "./help-catalog";
import {
  saveAdminKnowledgeArticle,recordClientHelpFeedback,createClientHelpRequest,
  resolveAdminHelpRequest,
} from "./help-service";

function expected(form:FormData,keys:readonly string[]):boolean {
  const found=[...form.keys()].filter(key=>!key.startsWith("$ACTION_"));
  return found.length===keys.length && found.every(key=>keys.includes(key)) &&
    keys.every(key=>form.getAll(key).length===1);
}
async function limit(role:"client"|"admin",scope:"help-admin"|"help-feedback"|"help-request",count:number) {
  const actor=await requireApplicationRole(role);
  if(!actor.userId)throw new Error("Session required.");
  if(process.env.NODE_ENV==="production")
    await (await import("@/lib/security/rate-limit")).enforceRateLimit(scope,actor.userId,count);
}
export async function publishHelpArticleAction(form:FormData):Promise<void> {
  await limit("admin","help-admin",40);
  const keys=["id","revision","title","summary","body","category","audience","keywords","intent"];
  if(!expected(form,keys))redirect("/admin/knowledge?result=invalid");
  const input=Object.fromEntries(["title","summary","body","category","audience","keywords"]
    .map(key=>[key,form.get(key)]));
  const intent=form.get("intent");
  const id=form.get("id"),revision=form.get("revision");
  if(!["draft","published","archived"].includes(String(intent))||
    typeof id!=="string"||typeof revision!=="string"||
    !/^(0|[1-9]\d{0,8})$/u.test(revision))redirect("/admin/knowledge?result=invalid");
  try {
    await saveAdminKnowledgeArticle(input,id||null,id?Number(revision):null,
      intent as "draft"|"published"|"archived");
  } catch {redirect("/admin/knowledge?result=review");}
  revalidatePath("/admin/knowledge");
  revalidatePath("/client/help");
  redirect("/admin/knowledge?result=saved");
}
export async function feedbackHelpArticleAction(form:FormData):Promise<void> {
  await limit("client","help-feedback",30);
  if(!expected(form,["id","helpful"]))redirect("/client/help?result=invalid");
  const id=form.get("id"),helpful=form.get("helpful");
  if(typeof id!=="string"||!["yes","no"].includes(String(helpful)))
    redirect("/client/help?result=invalid");
  try {await recordClientHelpFeedback(id,helpful==="yes");}
  catch {redirect("/client/help?result=invalid");}
  revalidatePath("/admin/knowledge");
  redirect("/client/help?result=feedback");
}
export async function createHelpRequestAction(form:FormData):Promise<void> {
  await limit("client","help-request",10);
  if(!expected(form,["subject","description","category"]))redirect("/client/help?result=invalid");
  try {await createClientHelpRequest({
    subject:form.get("subject"),description:form.get("description"),category:form.get("category"),
  });}catch{redirect("/client/help?result=invalid");}
  revalidatePath("/client/help");
  revalidatePath("/admin/support");
  redirect("/client/help?result=submitted");
}
export async function updateHelpRequestAction(form:FormData):Promise<void> {
  await limit("admin","help-admin",40);
  if(!expected(form,["id","status","reply"]))redirect("/admin/support?result=invalid");
  const id=form.get("id"),status=form.get("status"),reply=form.get("reply");
  if(typeof id!=="string"||typeof reply!=="string"||!["open","in-progress","resolved"].includes(String(status)))
    redirect("/admin/support?result=invalid");
  try {await resolveAdminHelpRequest(id,status as "open"|"in-progress"|"resolved",reply);}
  catch{redirect("/admin/support?result=invalid");}
  revalidatePath("/admin/support");
  revalidatePath("/client/help");
  redirect("/admin/support?result=saved");
}
