import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";

const virtual = value => "data:text/javascript,"+encodeURIComponent(value);
registerHooks({resolve(specifier, context, nextResolve) {
  if (specifier === "next/cache") return {url:virtual(
    "export function revalidatePath(path){globalThis.__studioActivation.revalidated.push(path)}"),shortCircuit:true};
  if (specifier === "@/features/authentication/authorization") return {url:virtual(
    "export async function requireApplicationRole(role){globalThis.__studioActivation.roles.push(role);if(globalThis.__studioActivation.denied)throw Error('Access denied');return {userId:'admin-fixture'}}"),shortCircuit:true};
  if (specifier === "./template-studio-service" &&
      context.parentURL?.endsWith("stage-template-studio-activation-action.ts")) return {url:virtual(
    "export async function stageStudioGlobalAtsActivation(id,expected){globalThis.__studioActivation.calls.push([id,expected]);if(globalThis.__studioActivation.stale)throw Error('Database details');return 9;}"),shortCircuit:true};
  return nextResolve(specifier,context);
}});
const {stageStudioActivationAction} = await import(
  "../src/features/document-generation/stage-template-studio-activation-action.ts");
const baseline={status:"idle",message:""};
const draft="studio-draft-sha256-"+"a".repeat(64);
function setup(id=draft,revision="0"){
  globalThis.__studioActivation={roles:[],calls:[],revalidated:[],stale:false,denied:false};
  const form=new FormData();form.set("draftId",id);form.set("expectedEventId",revision);
  return form;
}
test("Stage action accepts only a current revision and server-owned admin",async()=>{
  const form=setup();
  const result=await stageStudioActivationAction(baseline,form);
  assert.equal(result.status,"success");
  assert.equal(result.eventId,9);
  assert.deepEqual(globalThis.__studioActivation.roles,["admin"]);
  assert.deepEqual(globalThis.__studioActivation.calls,[[draft,0]]);
  assert.deepEqual(globalThis.__studioActivation.revalidated,["/admin/templates"]);
});
test("Built-in rollback is represented by null draft and explicit revision",async()=>{
  const form=setup("","17");
  const result=await stageStudioActivationAction(baseline,form);
  assert.equal(result.status,"success");
  assert.deepEqual(globalThis.__studioActivation.calls,[[null,17]]);
});
test("Deny clients and reject forged, duplicate, malformed, negative and huge inputs",async()=>{
  const variants=[
    form=>form.set("created_by_user_id","attacker"),
    form=>form.append("draftId",draft),
    form=>form.set("draftId","something-else"),
    form=>form.set("expectedEventId","-1"),
    form=>form.set("expectedEventId","1e15"),
    form=>form.set("expectedEventId","99999999999999999999999"),
  ];
  for(const edit of variants){
    const form=setup();edit(form);
    const result=await stageStudioActivationAction(baseline,form);
    assert.equal(result.status,"error");
    assert.equal(globalThis.__studioActivation.calls.length,0);
  }
  const form=setup();globalThis.__studioActivation.denied=true;
  await assert.rejects(stageStudioActivationAction(baseline,form),/Access denied/);
  assert.deepEqual(globalThis.__studioActivation.calls,[]);
});
test("Activation errors remain sanitized and do not claim success",async()=>{
  const form=setup();globalThis.__studioActivation.stale=true;
  const state=await stageStudioActivationAction(baseline,form);
  assert.equal(state.status,"error");
  assert.doesNotMatch(state.message,/Database details/);
});

test("Next.js action-envelope metadata does not become an authorization field",async()=>{
  const form=setup();form.set("$ACTION_ID_1","framework-envelope");
  const result=await stageStudioActivationAction(baseline,form);
  assert.equal(result.status,"success");
  assert.deepEqual(globalThis.__studioActivation.calls,[[draft,0]]);
});
