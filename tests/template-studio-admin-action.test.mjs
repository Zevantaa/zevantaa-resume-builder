import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const virtual = value => "data:text/javascript," + encodeURIComponent(value);
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === "next/cache") return { url: virtual("export function revalidatePath(path){globalThis.__studio.revalidated.push(path)}"), shortCircuit:true };
  if (specifier === "@/features/authentication/authorization") return { url:virtual(
    "export async function requireApplicationRole(role){globalThis.__studio.roles.push(role);if(globalThis.__studio.denied)throw Error('Denied');return {userId:'admin-fixture'}}"), shortCircuit:true };
  if (specifier === "./template-studio-service" && context.parentURL?.endsWith("save-template-studio-draft-action.ts")) return { url:virtual(
    "export async function saveTemplateStudioDraft(input){globalThis.__studio.saved.push(input);if(globalThis.__studio.broken)throw Error('Database unavailable');return {id:'studio-draft-fixture-id'}}"), shortCircuit:true };
  if (specifier.startsWith("@/") && context.parentURL?.endsWith("save-template-studio-draft-action.ts")) return {
    url:virtual("export class StudioDraftValidationError extends Error {}"),shortCircuit:true
  };
  return nextResolve(specifier,context);
}});
const { saveTemplateStudioDraftAction } = await import("../src/features/document-generation/save-template-studio-draft-action.ts");
const previous={status:"idle",message:""};
const manifest=()=>JSON.stringify({
  schemaVersion:1, outputKind:"global-ats-resume", title:"Approved Draft",
  pageSize:"A4", accentColor:"#0F2042", blocks:[{kind:"field",field:"identity.fullName"}],
});
function setup(){ globalThis.__studio={roles:[],revalidated:[],saved:[],denied:false,broken:false};const form=new FormData();form.set("manifest",manifest());return form; }
test("Template Studio action checks admin permission before any saving",async()=>{
  const form=setup();globalThis.__studio.denied=true;
  await assert.rejects(saveTemplateStudioDraftAction(previous,form),/Denied/);
  assert.deepEqual(globalThis.__studio.saved,[]);
  assert.deepEqual(globalThis.__studio.roles,["admin"]);
});
test("Template Studio action saves one inert JSON manifest and returns draft ID",async()=>{
  const form=setup();const state=await saveTemplateStudioDraftAction(previous,form);
  assert.equal(state.status,"success");assert.equal(state.draftId,"studio-draft-fixture-id");
  assert.equal(globalThis.__studio.saved[0].outputKind,"global-ats-resume");
  assert.deepEqual(globalThis.__studio.revalidated,["/admin/templates"]);
});
test("Template Studio action rejects injected actors, binary forms, duplicate fields, oversized input",async()=>{
  for(const modify of [
    form=>form.set("created_by_user_id","forged"),
    form=>form.append("manifest",manifest()),
    form=>form.set("manifest","x".repeat(24577)),
    form=>form.set("manifest","{broken"),
    form=>form.delete("manifest"),
  ]){const form=setup();modify(form);
    const state=await saveTemplateStudioDraftAction(previous,form);
    assert.equal(state.status,"error");assert.equal(globalThis.__studio.saved.length,0);
  }
});
test("Template Studio action does not expose internal database errors",async()=>{
  const form=setup();globalThis.__studio.broken=true;
  const state=await saveTemplateStudioDraftAction(previous,form);
  assert.equal(state.status,"error");
  assert.doesNotMatch(state.message,/Database unavailable/u);
});
test("Admin page mounts the form and no activation or publish action",()=>{
  const page=readFileSync("src/app/admin/templates/page.tsx","utf8");
  const form=readFileSync("src/features/document-generation/template-studio-draft-form.tsx","utf8");
  assert.match(page,/requireApplicationRole\("admin"\)/u);
  assert.match(page,/<TemplateStudioDraftForm key=\{selected\} initialKind=\{selected\}\s*\/>/u);
  assert.match(form,/accept="\.json,application\/json"/u);
  assert.match(form,/Save template draft/u);
  assert.doesNotMatch(form,/publishTemplate|activateTemplate|dangerouslySetInnerHTML/u);
});

test("Next.js action envelope metadata is allowed but never persisted as business input",async()=>{
  const form=setup();form.set("$ACTION_REF_0","framework-envelope");
  const result=await saveTemplateStudioDraftAction(previous,form);
  assert.equal(result.status,"success");
  assert.equal(globalThis.__studio.saved.length,1);
  assert.equal(Object.keys(globalThis.__studio.saved[0]).includes("$ACTION_REF_0"),false);
});
