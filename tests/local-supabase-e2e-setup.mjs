// Synthetic Auth+profile setup for disposable local Supabase only.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { pdfFixture } from "./fixtures/extraction-fixtures.mjs";

assert.equal(process.env.ZEVANTAA_LOCAL_E2E, "1");
assert.ok(!process.env.SUPABASE_ACCESS_TOKEN && !process.env.SUPABASE_DB_PASSWORD,
  "Hosted Supabase credentials are forbidden");
const url = "http://127.0.0.1:54321";
const settings=Object.fromEntries(readFileSync("output/supabase-local-status.env","utf8")
  .split(/\r?\n/).map(line=>line.match(/^([A-Z_]+)=(.*)$/u))
  .filter(Boolean).map(m=>[m[1],m[2].replace(/^["']|["']$/gu,"")]));
assert.ok(settings.SERVICE_ROLE_KEY && settings.ANON_KEY);
const db=createClient(url,settings.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const suffix=randomUUID();
const email=`zevantaa-e2e-local-${suffix}@example.invalid`;
const tempPassword=`ZevantaaTemporary-${suffix}`;
const newPassword=`ZevantaaUpdated-${randomUUID()}`;
const profileId=randomUUID();
const packageCode="indian-domestic";
const packageRecord=await db.from("package_definitions").select("code").eq("code",packageCode).maybeSingle();
assert.ifError(packageRecord.error);
if(!packageRecord.data){
  const result=await db.from("package_definitions").insert({
    code:packageCode,display_name:"Fictional Domestic QA",
    target_markets:["indian-domestic"],resume_format_families:["global-ats","domestic"],
    sort_order:1,is_active:true,
  });
  assert.ifError(result.error);
}
const created=await db.auth.admin.createUser({
  email,password:tempPassword,email_confirm:true,
  app_metadata:{must_change_password:true},
});
assert.ifError(created.error);
const userId=created.data.user?.id;
assert.ok(userId,"Synthetic Auth user not created");
const profile=await db.from("candidate_profiles").insert({
  id:profileId,full_name:"Fictional Resume Candidate",primary_email:email,
  mobile_number:"+910000000000",current_location:"Fictional City",
  relocation_preference:"not-specified",selected_package_code:packageCode,
  target_markets:["indian-domestic"],
  regional_intake:{version:1,global:{market:"india",targetJobTitle:"Analyst"}},
});
assert.ifError(profile.error);
const linked=await db.from("user_roles").insert({
  user_id:userId,role_code:"client",candidate_profile_id:profileId,account_status:"active",
});
assert.ifError(linked.error);
// Verify the exact browser credentials against real local GoTrue before UI testing.
// A failing preflight is an authentication/fixture defect, not a browser redirect defect.
const anonymous=createClient(url,settings.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const signedIn=await anonymous.auth.signInWithPassword({email,password:tempPassword});
assert.ifError(signedIn.error);
assert.equal(signedIn.data.user?.id,userId,"Local password sign-in returned a different user");
assert.equal(signedIn.data.user?.app_metadata?.must_change_password,true,
  "Temporary-password claim missing from local sign-in result");
assert.ifError((await anonymous.auth.signOut()).error);
console.log("PASS: exact temporary credentials and mandatory-change claim verified with local GoTrue");

// Separate fictional administrator for private Template Studio browser E2E.
const adminEmail=`zevantaa-e2e-admin-local-${suffix}@example.invalid`;
const adminPassword=`ZevantaaAdmin-${randomUUID()}`;
const adminCreated=await db.auth.admin.createUser({
  email:adminEmail,password:adminPassword,email_confirm:true,
});
assert.ifError(adminCreated.error);
const adminId=adminCreated.data.user?.id;
assert.ok(adminId,"Synthetic Studio administrator not created");
const adminRole=await db.from("user_roles").insert({
  user_id:adminId,role_code:"admin",account_status:"active",
});
assert.ifError(adminRole.error);

// A second, separately confirmed fictional client enables a genuine end-to-end
// admin PDF publication test. The temporary-password client above is untouched.
const deliveryId=randomUUID();
const deliverySourceId=randomUUID();
const deliveryEmail=`zevantaa-e2e-delivery-${suffix}@example.invalid`;
const deliveryPassword=`ZevantaaDelivery-${randomUUID()}`;
const deliveryAccount=await db.auth.admin.createUser({
  email:deliveryEmail,password:deliveryPassword,email_confirm:true,
  app_metadata:{must_change_password:false},
});
assert.ifError(deliveryAccount.error);
const deliveryUserId=deliveryAccount.data.user?.id;
assert.ok(deliveryUserId);
const deliveryProfile=await db.from("candidate_profiles").insert({
  id:deliveryId,full_name:"Mira Fictional Delivery",primary_email:deliveryEmail,
  mobile_number:"+910000000001",current_location:"Fictional City",
  relocation_preference:"not-specified",selected_package_code:packageCode,
  target_markets:["indian-domestic"],professional_summary:
    "Fictional analyst experienced in process improvement, reporting and coordinated project delivery.",
  regional_intake:{version:1,global:{market:"india",targetJobTitle:"Operations Analyst"}},
});
assert.ifError(deliveryProfile.error);
assert.ifError((await db.from("user_roles").insert({
  user_id:deliveryUserId,role_code:"client",
  candidate_profile_id:deliveryId,account_status:"active",
})).error);
// Match the durable provisioning ledger created by the real admin workflow.
// The document library resolves client details through this ledger.
assert.ifError((await db.from("client_onboarding_invitations").insert({
  candidate_profile_id:deliveryId,auth_user_id:deliveryUserId,
  email:deliveryEmail,account_status:"active",delivery_status:"not-sent",
  attempt_count:0,created_by_user_id:adminId,
})).error);
assert.ifError((await db.from("profile_work_experiences").insert({
  candidate_profile_id:deliveryId,sort_order:0,employer_name:"Example Fictional Company",
  job_title:"Operations Analyst",start_date:"2023",is_current_role:true,
  description:"Owned fictional process reporting, quality improvements and project coordination.",
  highlights:["Designed documented workflows","Produced weekly operational reporting"],
})).error);
assert.ifError((await db.from("profile_skills").insert({
  candidate_profile_id:deliveryId,sort_order:0,name:"Operations Reporting",
})).error);
const sourceKey=`${deliveryId}/source-resume/${deliverySourceId}.pdf`;
const sourceBytes=Buffer.from("%PDF-1.4\\n1 0 obj<</Type/Catalog>>endobj\\nstartxref\\n9\\n%%EOF\\n");
assert.ifError((await db.storage.from("candidate-intake-private").upload(
  sourceKey,sourceBytes,{contentType:"application/pdf",upsert:false}
)).error);
assert.ifError((await db.from("file_records").insert({
  id:deliverySourceId,candidate_profile_id:deliveryId,purpose:"source-resume",
  original_file_name:"fictional-delivery-source.pdf",
  stored_file_name:deliverySourceId+".pdf",mime_type:"application/pdf",
  file_extension:"pdf",size_bytes:sourceBytes.length,
  content_sha256:createHash("sha256").update(sourceBytes).digest("hex"),
  storage_bucket_name:"candidate-intake-private",storage_object_key:sourceKey,
  access_level:"private",status:"available",version_number:1,
  uploaded_at:new Date().toISOString(),
})).error);
assert.ifError((await db.from("candidate_profiles").update({
  existing_resume_file_id:deliverySourceId,
}).eq("id",deliveryId)).error);
assert.ifError((await db.from("profile_resume_reviews").insert({
  candidate_profile_id:deliveryId,source_file_id:deliverySourceId,
  extractor:"pdfjs-dist",normalized_text_sha256:"a".repeat(64),
  approved_entries:[{source:"fictional-local-qa"}],approved_entry_count:1,
  confirmed_by_user_id:adminId,review_mode:"admin-confirmed",
})).error);
const deliveryRevision=await db.from("candidate_profiles")
  .select("career_revision,gcc_photo_file_id,selected_package_code")
  .eq("id",deliveryId).single();
assert.ifError(deliveryRevision.error);
const accepted=await db.rpc("confirm_client_onboarding",{
  p_profile_id:deliveryId,p_actor_id:deliveryUserId,
  p_revision:deliveryRevision.data.career_revision,
  p_source:deliverySourceId,
  p_photo:deliveryRevision.data.gcc_photo_file_id,
  p_package:deliveryRevision.data.selected_package_code,
});
assert.ifError(accepted.error);
assert.equal(accepted.data,true,"Fictional document client confirmation must succeed");
console.log("PASS: fictional local delivery client, verified source and snapshot confirmation");

// Independent, source-reviewed fictional client with deliberately unanswered
// regional questions. No document confirmation or production access.
const deferredProfileId=randomUUID();
const deferredSourceId=randomUUID();
const deferredEmail=`zevantaa-e2e-deferred-${suffix}@example.invalid`;
const deferredPassword=`ZevantaaDeferred-${randomUUID()}`;
const deferredAccount=await db.auth.admin.createUser({
  email:deferredEmail,password:deferredPassword,email_confirm:true,
  app_metadata:{must_change_password:false},
});
assert.ifError(deferredAccount.error);
const deferredUserId=deferredAccount.data.user?.id;
assert.ok(deferredUserId);
assert.ifError((await db.from("candidate_profiles").insert({
  id:deferredProfileId,full_name:"Fictional Deferred Candidate",
  primary_email:deferredEmail,mobile_number:"+910000000002",
  current_location:"Fictional City",relocation_preference:"not-specified",
  selected_package_code:packageCode,target_markets:["indian-domestic"],
  regional_intake:{version:1},
})).error);
assert.ifError((await db.from("user_roles").insert({
  user_id:deferredUserId,role_code:"client",
  candidate_profile_id:deferredProfileId,account_status:"active",
})).error);
// Mirror a normally provisioned client with verified career facts and the
// durable invitation ledger. The destination answers remain deliberately empty.
assert.ifError((await db.from("client_onboarding_invitations").insert({
  candidate_profile_id:deferredProfileId,auth_user_id:deferredUserId,
  email:deferredEmail,account_status:"active",delivery_status:"not-sent",
  attempt_count:0,created_by_user_id:adminId,
})).error);
assert.ifError((await db.from("profile_work_experiences").insert({
  candidate_profile_id:deferredProfileId,sort_order:0,
  employer_name:"Fictional Example Firm",job_title:"Business Analyst",
  start_date:"2022-01",is_current_role:true,
  description:"Documented example processes and operational reporting.",
  highlights:["Recorded reporting improvements"],
})).error);
assert.ifError((await db.from("profile_skills").insert({
  candidate_profile_id:deferredProfileId,sort_order:0,name:"Reporting",
})).error);
const deferredKey=`${deferredProfileId}/source-resume/${deferredSourceId}.pdf`;
assert.ifError((await db.storage.from("candidate-intake-private").upload(
  deferredKey,sourceBytes,{contentType:"application/pdf",upsert:false}
)).error);
assert.ifError((await db.from("file_records").insert({
  id:deferredSourceId,candidate_profile_id:deferredProfileId,purpose:"source-resume",
  original_file_name:"fictional-deferred-source.pdf",
  stored_file_name:deferredSourceId+".pdf",mime_type:"application/pdf",
  file_extension:"pdf",size_bytes:sourceBytes.length,
  content_sha256:createHash("sha256").update(sourceBytes).digest("hex"),
  storage_bucket_name:"candidate-intake-private",storage_object_key:deferredKey,
  access_level:"private",status:"available",version_number:1,
  uploaded_at:new Date().toISOString(),
})).error);
assert.ifError((await db.from("candidate_profiles").update({
  existing_resume_file_id:deferredSourceId,
}).eq("id",deferredProfileId)).error);
assert.ifError((await db.from("profile_resume_reviews").insert({
  candidate_profile_id:deferredProfileId,source_file_id:deferredSourceId,
  extractor:"pdfjs-dist",normalized_text_sha256:"b".repeat(64),
  approved_entries:[{source:"fictional-deferred-qa"}],approved_entry_count:1,
  confirmed_by_user_id:adminId,review_mode:"admin-confirmed",
})).error);
const deferredJobCount=await db.from("document_regeneration_jobs")
  .select("id",{count:"exact",head:true}).eq("candidate_profile_id",deferredProfileId);
assert.ifError(deferredJobCount.error);
assert.equal(deferredJobCount.count,0,"Regional skip fixture must not pre-enqueue documents");
console.log("PASS: regional-deferral fixture has a reviewed source and no confirmed outputs");


// Separate real local Auth fixture for scan recovery. A real image-only PDF is
// stored under the same private object convention as actual intake uploads.
const scanProfileId=randomUUID(),scanSourceId=randomUUID();
const scanEmail=`zevantaa-e2e-scan-${suffix}@example.invalid`,scanPassword=`ZevantaaScan-${randomUUID()}`;
const scanAccount=await db.auth.admin.createUser({email:scanEmail,password:scanPassword,email_confirm:true,app_metadata:{must_change_password:false}});
assert.ifError(scanAccount.error);
const scanUserId=scanAccount.data.user?.id;assert.ok(scanUserId);
assert.ifError((await db.from("candidate_profiles").insert({
 id:scanProfileId,full_name:"Fictional Scan Candidate",primary_email:scanEmail,mobile_number:"+910000000003",current_location:"Fictional City",
 relocation_preference:"not-specified",selected_package_code:packageCode,target_markets:["indian-domestic"],regional_intake:{version:1},
})).error);
assert.ifError((await db.from("user_roles").insert({user_id:scanUserId,role_code:"client",candidate_profile_id:scanProfileId,account_status:"active"})).error);
assert.ifError((await db.from("client_onboarding_invitations").insert({
  candidate_profile_id:scanProfileId,auth_user_id:scanUserId,email:scanEmail,account_status:"active",delivery_status:"not-sent",
  attempt_count:0,created_by_user_id:adminId,
})).error);
const scanBytes=pdfFixture([""],{imageOnly:true});
const scanKey=`${scanProfileId}/source-resume/${scanSourceId}.pdf`;
assert.ifError((await db.storage.from("candidate-intake-private").upload(scanKey,scanBytes,{contentType:"application/pdf",upsert:false})).error);
assert.ifError((await db.from("file_records").insert({
 id:scanSourceId,candidate_profile_id:scanProfileId,purpose:"source-resume",original_file_name:"fictional-scan.pdf",stored_file_name:scanSourceId+".pdf",
 mime_type:"application/pdf",file_extension:"pdf",size_bytes:scanBytes.length,content_sha256:createHash("sha256").update(scanBytes).digest("hex"),
 storage_bucket_name:"candidate-intake-private",storage_object_key:scanKey,access_level:"private",status:"available",version_number:1,uploaded_at:new Date().toISOString(),
})).error);
assert.ifError((await db.from("candidate_profiles").update({existing_resume_file_id:scanSourceId}).eq("id",scanProfileId)).error);
// Explicit needs-input state mirrors the real extraction test for image-only PDFs.
// The binary extraction and assessment transitions are covered by worker tests.
assert.ifError((await db.from("resume_processing_jobs").update({status:"needs-input",completed_at:new Date().toISOString(),extractor:"pdfjs-dist",
 structured_result:{schemaVersion:1,engineVersion:"resume-engine-v2.1",reviewRevision:randomUUID(),sourceFileId:scanSourceId,pageCount:1,autoAcceptable:false,proposals:[],parserWarnings:[],extractionWarnings:[{code:"low-text-page",message:"Page 1 has little extractable text."}]},
 readiness_findings:[{code:"source-unreadable",message:"This PDF has insufficient readable text and may be a scan. Enter the career details manually."}],
}).eq("candidate_profile_id",scanProfileId).eq("source_file_id",scanSourceId)).error);
const scanProfileCheck=await db.from("candidate_profiles").select("existing_resume_file_id").eq("id",scanProfileId).single();
assert.ifError(scanProfileCheck.error);assert.equal(scanProfileCheck.data.existing_resume_file_id,scanSourceId);
const scanJobCheck=await db.from("resume_processing_jobs").select("status,structured_result,input_confirmed_at").eq("candidate_profile_id",scanProfileId).eq("source_file_id",scanSourceId).single();
assert.ifError(scanJobCheck.error);assert.equal(scanJobCheck.data.status,"needs-input");assert.equal(scanJobCheck.data.input_confirmed_at,null);
assert.equal(scanJobCheck.data.structured_result.sourceFileId,scanSourceId);
console.log("PASS: private image-only PDF recovery fixture created and its exact pending review state verified");


// Fictional readable review: exercise the opt-out UX with a stored extraction.
const quickProfileId=randomUUID(),quickSourceId=randomUUID();
const quickEmail="zevantaa-e2e-quick-"+suffix+"@example.invalid",quickPassword="ZevantaaQuick-"+randomUUID();
const quickAccount=await db.auth.admin.createUser({email:quickEmail,password:quickPassword,email_confirm:true,app_metadata:{must_change_password:false}});
assert.ifError(quickAccount.error);const quickUserId=quickAccount.data.user?.id;assert.ok(quickUserId);
assert.ifError((await db.from("candidate_profiles").insert({id:quickProfileId,full_name:"Fictional Quick Candidate",primary_email:quickEmail,mobile_number:"+910000000004",current_location:"Fictional City",relocation_preference:"not-specified",selected_package_code:packageCode,target_markets:["indian-domestic"],regional_intake:{version:1,global:{market:"india",targetJobTitle:"Analyst"}}})).error);
assert.ifError((await db.from("user_roles").insert({user_id:quickUserId,role_code:"client",candidate_profile_id:quickProfileId,account_status:"active"})).error);
assert.ifError((await db.from("client_onboarding_invitations").insert({candidate_profile_id:quickProfileId,auth_user_id:quickUserId,email:quickEmail,account_status:"active",delivery_status:"not-sent",attempt_count:0,created_by_user_id:adminId})).error);
const quickBytes=pdfFixture(["Fictional Quick Candidate","Experience","Analyst | Example Company | 2020 - 2024","Prepared reports.","Skills","Financial Reporting","SQL","Data Analysis"]);
const quickKey=quickProfileId+"/source-resume/"+quickSourceId+".pdf";
assert.ifError((await db.storage.from("candidate-intake-private").upload(quickKey,quickBytes,{contentType:"application/pdf",upsert:false})).error);
assert.ifError((await db.from("file_records").insert({id:quickSourceId,candidate_profile_id:quickProfileId,purpose:"source-resume",original_file_name:"fictional-quick.pdf",stored_file_name:quickSourceId+".pdf",mime_type:"application/pdf",file_extension:"pdf",size_bytes:quickBytes.length,content_sha256:createHash("sha256").update(quickBytes).digest("hex"),storage_bucket_name:"candidate-intake-private",storage_object_key:quickKey,access_level:"private",status:"available",version_number:1,uploaded_at:new Date().toISOString()})).error);
assert.ifError((await db.from("candidate_profiles").update({existing_resume_file_id:quickSourceId}).eq("id",quickProfileId)).error);
const quickRevision=randomUUID();
const quickProposals=[
 {id:"employment:0:"+quickRevision,section:"employment",sourceLines:[3,4],fields:{jobTitle:"Analyst",employerName:"Example Company",location:"",startDate:"2020",endDate:"2024",isCurrentRole:"false",description:"",highlights:"Prepared reports."}},
 ...["Financial Reporting","SQL","Data Analysis"].map((name,i)=>({id:"skills:"+(i+1)+":"+quickRevision,section:"skills",sourceLines:[6+i],fields:{name}}))
];
const quickJob=await db.from("resume_processing_jobs").update({status:"needs-input",completed_at:new Date().toISOString(),extractor:"pdfjs-dist",normalized_text_sha256:"d".repeat(64),structured_result:{schemaVersion:1,engineVersion:"resume-engine-v2.1",reviewRevision:quickRevision,sourceFileId:quickSourceId,pageCount:1,autoAcceptable:true,proposals:quickProposals,parserWarnings:[],extractionWarnings:[]},readiness_findings:[{code:"client-confirmation-required",message:"Review prepared facts."}]}).eq("candidate_profile_id",quickProfileId).eq("source_file_id",quickSourceId).select("id,status").single();
assert.ifError(quickJob.error);assert.equal(quickJob.data.status,"needs-input");
console.log("PASS: fictional quick-review fixture prepared");

mkdirSync("output",{recursive:true});
writeFileSync("output/local-e2e-credentials.env", [
  `email=${email}`,`temporary=${tempPassword}`,`permanent=${newPassword}`,
  `userId=${userId}`,`profileId=${profileId}`,
  `adminEmail=${adminEmail}`,`adminPassword=${adminPassword}`,
  `deliveryUserId=${deliveryUserId}`,`deliveryProfileId=${deliveryId}`,
  `deliveryEmail=${deliveryEmail}`,`deliveryPassword=${deliveryPassword}`,
  `deferredEmail=${deferredEmail}`,`deferredPassword=${deferredPassword}`,
  `quickEmail=${quickEmail}`,`quickPassword=${quickPassword}`,`quickProfileId=${quickProfileId}`,
  `scanEmail=${scanEmail}`,`scanPassword=${scanPassword}`,`scanSourceId=${scanSourceId}`,`scanSha256=${createHash("sha256").update(scanBytes).digest("hex")}`,`deferredSourceId=${deferredSourceId}`,
].join("\n"),{mode:0o600});
console.log("PASS: synthetic client profile, linked Auth user and temporary password flag created locally");
