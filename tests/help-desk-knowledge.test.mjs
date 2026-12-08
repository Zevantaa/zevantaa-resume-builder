import { test } from "node:test";
import assert from "node:assert/strict";
import { validateHelpInput, searchHelpArticles, helpContextFromPath } from
  "../src/features/help-desk/help-catalog.ts";
const article=(id,title,keywords=[],audience="client",status="published",category="onboarding")=>({
  id,title,summary:"Complete the required steps using the client account.",
  body:"Only human-authored knowledge is shown. No invented eligibility details.",
  keywords,audience,status,category,revision:1,updated_at:"",published_at:"",
});
test("Knowledge search is deterministic, keyword-aware and rejects unpublished or wrong-audience articles",()=>{
  const a=article("a","How to skip regional onboarding",["opt out","defer"],"client");
  const b=article("b","Internal administrative password reset",["admin"],"admin");
  const c=article("c","Secret unapproved response",["skip"],"client","draft");
  const d=article("d","Where are documents?",["download"],"both","published","documents");
  assert.deepEqual(searchHelpArticles([a,b,c,d],"opt out",undefined,"client").map(x=>x.id),["a"]);
  assert.deepEqual(searchHelpArticles([a,b,c,d],"skip",undefined,"client").map(x=>x.id),["a"]);
  assert.equal(searchHelpArticles([a,b,c,d],"admin",undefined,"client").length,0);
  assert.deepEqual(searchHelpArticles([a,b,c,d],"download",undefined,"admin").map(x=>x.id),["d"]);
  assert.equal(searchHelpArticles([a,b,c,d],"nonexistent phrase",undefined,"client").length,0);
});
test("Contextual help selects the longest matching route and leaves unknown paths generic",()=>{
  assert.equal(helpContextFromPath("/client/regional-intake"),"regional");
  assert.equal(helpContextFromPath("/client/documents/history"),"documents");
  assert.equal(helpContextFromPath("/admin/templates"),"documents");
  assert.equal(helpContextFromPath("/unknown"),undefined);
});
test("Only bounded, approved human-written knowledge definitions can be saved",()=>{
  const valid={title:"How can I finish onboarding?",summary:"Check and confirm your profile details.",
    body:"Upload a resume, review facts, then complete applicable preferences.",
    category:"onboarding",audience:"client",keywords:"start,upload,start"};
  const parsed=validateHelpInput(valid);
  assert.deepEqual(parsed.keywords,["start","upload"]);
  for(const bad of [
    {...valid,title:"x"}, {...valid,audience:"public"},
    {...valid,category:"unknown"}, {...valid,body:"short"},
    {...valid,keywords:Array.from({length:21},(_,i)=>"tag"+i)},
    {...valid,body:"Body with a \u0000 null byte"},
  ]) assert.throws(()=>validateHelpInput(bad));
});
