import assert from "node:assert/strict";
import {test} from "node:test";
import {registerHooks} from "node:module";
const mockModule=s=>"data:text/javascript,"+encodeURIComponent(s);
registerHooks({resolve(specifier,context,next){
 if(specifier==="server-only")return {url:mockModule("export {}"),shortCircuit:true};
 if(specifier==="@/lib/supabase/admin")return {url:mockModule("export function createSupabaseAdminClient(){return globalThis.reprocessDb}"),shortCircuit:true};
 if(specifier==="./contact-profile-service")return {url:mockModule("export async function resolveLinkedClientProfile(){return globalThis.reprocessLinked}"),shortCircuit:true};
 if(specifier.startsWith("@/features/"))return next(new URL("../src/"+specifier.slice(2)+".ts",import.meta.url).href,context);
 return next(specifier,context);
}});
const {queueCurrentResumeReprocessing}=await import("../src/features/client-portal/resume-reprocessing-service.ts");
const profileId="11111111-1111-4111-8111-111111111111",sourceId="22222222-2222-4222-8222-222222222222",jobId="33333333-3333-4333-8333-333333333333";
function fixture({status="needs-input",confirmed=false,priorReview=false,current=false,concurrent=false,linked=true}={}){
 const job={id:jobId,candidate_profile_id:profileId,source_file_id:sourceId,status,updated_at:"2026-12-09T00:00:00Z",structured_result:current?{engineVersion:"resume-engine-v2.2",reviewRevision:"fresh",proposals:[]}: {proposals:[{id:"old"}]},input_confirmed_at:confirmed?"2026-12-08T00:00:00Z":null};
 const calls=[];
 const rows={candidate_profiles:[{id:profileId,existing_resume_file_id:sourceId,archived_at:null}],resume_processing_jobs:[job],profile_resume_reviews:priorReview?[{id:"review",candidate_profile_id:profileId,source_file_id:sourceId}]:[]};
 globalThis.reprocessLinked=linked?{profileId,userId:"user"}:null;
 globalThis.reprocessDb={from(table){
   let update;const filters=[];
   const q={select(){return q},eq(k,v){filters.push([k,v]);return q},is(k,v){filters.push([k,v]);return q},update(v){update=v;calls.push({table,update:v,filters});return q},
   async maybeSingle(){const row=rows[table].find(r=>filters.every(([k,v])=>r[k]===v));if(update){if(!row||concurrent)return {data:null,error:null};Object.assign(row,update);}return {data:row??null,error:null};},
   async limit(){return {data:rows[table].filter(r=>filters.every(([k,v])=>r[k]===v)),error:null}}};
   return q;
 }};
 return {job,calls};
}
test("old unconfirmed current draft is queued without touching canonical data or deleting evidence",async()=>{
 const f=fixture();const old=f.job.structured_result;
 assert.equal((await queueCurrentResumeReprocessing(jobId,sourceId,"",true)).ok,true);
 assert.equal(f.job.status,"pending");assert.equal(f.job.structured_result,old);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].table,"resume_processing_jobs");
 assert.deepEqual(f.calls[0].filters,[["id",jobId],["candidate_profile_id",profileId],["source_file_id",sourceId],["status","needs-input"],["updated_at","2026-12-09T00:00:00Z"],["input_confirmed_at",null]]);
});
test("confirmation, prior review, stale browser or foreign source cannot reset a job",async()=>{
 for(const opts of [{confirmed:true},{priorReview:true},{current:true},{linked:false},{concurrent:true},{status:"completed"}]){
   const f=fixture(opts);assert.equal((await queueCurrentResumeReprocessing(jobId,sourceId,"",true)).ok,false);
   assert.notEqual(f.job.status,"pending");
 }
 const f=fixture();assert.equal((await queueCurrentResumeReprocessing(jobId,"foreign","",true)).ok,false);assert.equal(f.calls.length,0);
});
test("explicit refresh requires the current review revision",async()=>{
 const f=fixture({current:true});assert.equal((await queueCurrentResumeReprocessing(jobId,sourceId,"old",false)).ok,false);
 assert.equal((await queueCurrentResumeReprocessing(jobId,sourceId,"fresh",false)).ok,true);
 assert.equal(f.job.status,"pending");
});
