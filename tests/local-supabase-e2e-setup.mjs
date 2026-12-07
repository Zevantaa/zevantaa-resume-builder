// Synthetic Auth+profile setup for disposable local Supabase only.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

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

mkdirSync("output",{recursive:true});
writeFileSync("output/local-e2e-credentials.env", [
  `email=${email}`,`temporary=${tempPassword}`,`permanent=${newPassword}`,
  `userId=${userId}`,`profileId=${profileId}`,
  `adminEmail=${adminEmail}`,`adminPassword=${adminPassword}`,
].join("\n"),{mode:0o600});
console.log("PASS: synthetic client profile, linked Auth user and temporary password flag created locally");
